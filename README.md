# Blanket Run

Full-stack coordination platform for routing donated blankets and jackets between collection points, volunteers, and shelters.

- **Live Application**: https://blanket-run-dev.amplify.app/
- **API Endpoint (`ap-southeast-2`)**: https://qzoczfnvoa.execute-api.ap-southeast-2.amazonaws.com

---

## Architecture & Repository Layout

The project is separated into two independent directories:

```text
blanket-run-dev/
├── backend/
│   ├── template.yaml                  # AWS SAM template (API Gateway + Lambdas + optional DynamoDB tables)
│   ├── seed.py                        # Idempotently seeds 3 collection points, 3 shelters, 0 pickups
│   ├── build_zips.py                  # Builds unified (blanket_run_api.zip) and per-handler Lambda zips
│   ├── local_server.py                # Local HTTP server routing requests to lambda_function.py
│   ├── requirements.txt               # Lambda runtime dependencies (boto3)
│   ├── requirements-dev.txt           # Test dependencies (boto3, pytest, moto[dynamodb])
│   ├── src/
│   │   ├── lambda_function.py         # Unified API Gateway v1/v2 router entrypoint
│   │   ├── common/
│   │   │   ├── config.py              # DynamoDB table names and CORS origin from env vars
│   │   │   ├── db.py                  # Cached boto3 DynamoDB client/resource, TypeSerializer, pagination
│   │   │   └── http.py                # Request validation, CORS headers, JSON response helpers
│   │   └── handlers/
│   │       ├── dashboard.py           # GET /dashboard
│   │       ├── collection_points.py   # GET/POST /collection-points, PATCH /collection-points/{pointId}
│   │       ├── shelters.py            # GET/POST /shelters, PATCH /shelters/{id}/needs
│   │       ├── pickups.py             # POST /claims, PATCH /claims/{id}/status, /pickups endpoints
│   │       └── seed.py                # Starter dataset definitions and seeder logic
│   └── tests/
│       ├── conftest.py                # Moto DynamoDB fixtures matching table key schemas
│       ├── test_dashboard_and_seed.py # Seed, /dashboard, /claims, /shelters/{id}/needs, router tests
│       ├── test_double_claim.py       # Concurrent double-claim 409, cancel-restore, delivery clamp tests
│       └── test_midroute_reroute.py   # Mid-route need reduction flagging and reroute alert clearing tests
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js                 # Vite config with /api proxy fallback for local backend
    ├── tailwind.config.js
    ├── .env.example                   # VITE_API_BASE_URL template
    └── src/
        ├── App.jsx                    # 3-tab state container, 409 conflict handling, BroadcastChannel sync
        ├── api/client.js              # Fetch client reading VITE_API_BASE_URL
        ├── components/
        │   ├── Navbar.jsx
        │   ├── StatsBar.jsx
        │   ├── StatusBadge.jsx
        │   ├── UrgencyBadge.jsx
        │   ├── CollectionPointForm.jsx
        │   ├── ShelterForm.jsx
        │   └── RerouteModal.jsx
        └── pages/
            ├── VolunteerView.jsx      # Hub stock cards, inline claim form, Simulate Concurrent Claim
            ├── ShelterView.jsx        # Shelter cards with immediate -5/-1/+1/+5 need controls
            └── LogisticsLogView.jsx   # Pickups table with lifecycle actions and amber alert banners
```

---

## DynamoDB Data Model

All three tables use single-attribute string partition keys:

| Table | Partition Key | Attributes |
|---|---|---|
| `CollectionPoints` | `pointId` (`S`) | `name`, `location`, `blanketsAvailable`, `jacketsAvailable`, `updatedAt` |
| `Shelters` | `shelterId` (`S`) | `name`, `location`, `blanketsNeeded`, `jacketsNeeded`, `urgency` (`HIGH` \| `MEDIUM` \| `LOW`), `updatedAt` |
| `Pickups` | `pickupId` (`S`) | `volunteerName`, `pointId`, `shelterId`, `itemType` (`blankets` \| `jackets`), `quantity`, `status` (`CLAIMED` \| `IN_TRANSIT` \| `DELIVERED` \| `CANCELLED`), `alertMessage`, `updatedAt` |

---

## Core Concurrency & Logistics Guarantees

1. **Double-Claim Prevention (`POST /claims` or `POST /pickups`)**
   - Executes DynamoDB `transact_write_items` with:
     - `Update` on `CollectionPoints`: `ConditionExpression = attribute_exists(pointId) AND #avail >= :qty`
     - `ConditionCheck` on `Shelters`: `attribute_exists(shelterId)`
     - `Put` on `Pickups`: `ConditionExpression = attribute_not_exists(pickupId)`
   - On `ConditionalCheckFailedException` or `TransactionCanceledException`, the API returns **HTTP `409 Conflict`**. The frontend surfaces a red conflict alert and automatically refreshes live inventory.

2. **Mid-Route Shelter Need Changes (`PATCH /shelters/{id}/needs` or `PATCH /shelters/{shelterId}`)**
   - Updates `blanketsNeeded` / `jacketsNeeded` (and optional `urgency`), then scans `Pickups` for active `IN_TRANSIT` runs heading to that shelter.
   - Whenever total inbound `IN_TRANSIT` quantity exceeds the updated need, affected `IN_TRANSIT` pickups are flagged in `alertMessage` with a `REROUTE WARNING`. If demand later increases above inbound volume, stale reroute alerts are cleared.

3. **Safe Status Transitions (`PATCH /claims/{id}/status` or `PATCH /pickups/{pickupId}`)**
   - `CLAIMED → IN_TRANSIT`: Conditionally updates status.
   - `CLAIMED | IN_TRANSIT → CANCELLED`: Atomically marks the pickup `CANCELLED` and restores `quantity` back to `CollectionPoints`.
   - `IN_TRANSIT → DELIVERED`: Atomically marks the pickup `DELIVERED`, clears `alertMessage`, and decrements `Shelters` need (clamped at `0`).
   - `rerouteShelterId` (on `IN_TRANSIT` pickups): Reassigns the destination shelter atomically and clears `alertMessage`.

---

## API Reference

| Method & Path | Description |
|---|---|
| `GET /dashboard` | Returns `{ collectionPoints, shelters, pickups }` |
| `POST /claims` | Atomically claims stock and creates a `CLAIMED` pickup (`409` on stock conflict) |
| `PATCH /claims/{id}/status` | Transitions pickup `status` or reassigns via `rerouteShelterId` |
| `GET /collection-points` | Lists all collection points |
| `POST /collection-points` | Creates a collection point |
| `PATCH /collection-points/{pointId}` | Updates or restocks a collection point |
| `GET /shelters` | Lists shelters sorted by urgency (`HIGH` → `MEDIUM` → `LOW`) |
| `POST /shelters` | Registers a shelter |
| `PATCH /shelters/{id}/needs` | Updates shelter needs and flags affected `IN_TRANSIT` pickups |
| `GET /pickups` | Lists pickups with optional `status`, `shelterId`, `pointId`, `volunteerName` filters |

All responses include CORS headers (`Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`).

---

## Frontend Views

- **Volunteer View**: Displays collection point inventory cards with inline shelter/item/quantity controls, **Claim Pickup**, and a **Simulate Concurrent Claim** button (`Promise.allSettled` firing two simultaneous claims) to demonstrate atomic `409 Conflict` protection.
- **Shelter View**: Displays shelter cards with urgency badges, inbound `IN_TRANSIT` counts, and immediate `-5` / `-1` / `+1` / `+5` controls to trigger mid-route updates.
- **Live Logistics Log**: Displays all pickups with **Mark In Transit**, **Mark Delivered**, **Reroute**, and **Cancel** actions, plus a prominent amber warning banner beneath any pickup with an `alertMessage`.
- **Cross-Tab Sync**: Uses `BroadcastChannel` (`blanket-run-sync`) so updates in one browser tab immediately refresh other open tabs.

---

## Local Setup & Testing

### Backend (`backend/`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements-dev.txt
.\.venv\Scripts\pytest.exe tests -v
```

Run the backend locally against your AWS DynamoDB tables:

```powershell
.\.venv\Scripts\python.exe local_server.py --port 8000
```

Seed initial data (3 collection points, 3 shelters, 0 pickups):

```powershell
.\.venv\Scripts\python.exe seed.py
```

#### Backend Environment Variables

| Variable | Default | Description |
|---|---|---|
| `COLLECTION_POINTS_TABLE` | `CollectionPoints` | DynamoDB table name for collection hubs |
| `SHELTERS_TABLE` | `Shelters` | DynamoDB table name for shelters |
| `PICKUPS_TABLE` | `Pickups` | DynamoDB table name for volunteer pickups |
| `ALLOWED_ORIGIN` | `*` | CORS `Access-Control-Allow-Origin` header value |

### Frontend (`frontend/`)

```powershell
cd frontend
npm install
npm run dev
```

Configure `frontend/.env` (see [frontend/.env.example](frontend/.env.example)):

```env
VITE_API_BASE_URL=https://qzoczfnvoa.execute-api.ap-southeast-2.amazonaws.com
```

Build for production:

```powershell
npm run build
```

---

## Deployment

### Backend (AWS Lambda + API Gateway)

- **Single-Function Zip (AWS Console)**:
  ```powershell
  python backend/build_zips.py
  ```
  Upload `backend/dist/blanket_run_api.zip` to a Python 3.12+ Lambda function with handler `lambda_function.lambda_handler` (recommended: `15s` timeout, `256 MB` memory, DynamoDB permissions on `CollectionPoints`, `Shelters`, and `Pickups`) behind an API Gateway HTTP API with `ANY /{proxy+}` and CORS enabled.
- **AWS SAM** (`CreateTables=false` by default to reuse existing DynamoDB tables):
  ```powershell
  sam build --template-file backend/template.yaml
  sam deploy --guided
  ```

### Frontend (AWS Amplify)

Deployed at **https://blanket-run-dev.amplify.app/** with app root `frontend/`, build command `npm run build`, output directory `dist`, and environment variable `VITE_API_BASE_URL` pointing to the API Gateway endpoint.

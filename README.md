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
│   │       ├── shelters.py            # GET/POST /shelters, PATCH /shelters/{id}/needs (+ smart reroute hints)
│   │       ├── pickups.py             # POST /claims, PATCH /claims/{id}/status, POST /claims/{id}/reroute, /pickups
│   │       └── seed.py                # Starter dataset definitions and seeder logic
│   └── tests/
│       ├── conftest.py                # Moto DynamoDB fixtures matching table key schemas
│       ├── test_dashboard_and_seed.py # Seed, /dashboard, /claims, /shelters/{id}/needs, router tests
│       ├── test_double_claim.py       # Concurrent double-claim 409, cancel-restore, delivery clamp tests
│       └── test_midroute_reroute.py   # Mid-route alerts, smart reroute suggestions, split-and-reroute tests
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js                 # Vite config with /api proxy fallback for local backend
    ├── tailwind.config.js
    ├── .env.example                   # VITE_API_BASE_URL template
    └── src/
        ├── App.jsx                    # 3-tab state container, 409 conflict handling, BroadcastChannel sync
        ├── index.css                  # Tailwind setup and 1s update flash keyframes
        ├── api/client.js              # Fetch client reading VITE_API_BASE_URL
        ├── hooks/
        │   └── useValueFlash.js       # Tracks live stock drops and alert arrivals for 1s visual highlights
        ├── components/
        │   ├── Navbar.jsx             # Sticky glassmorphic top bar with solid pill tabs & alert counter
        │   ├── StatsBar.jsx           # 4-card KPI bar (Blankets, Jackets, Active Pickups, Open Alerts)
        │   ├── ActivityFeed.jsx       # Timestamped live event timeline sidebar
        │   ├── StatusBadge.jsx
        │   ├── UrgencyBadge.jsx
        │   ├── CollectionPointForm.jsx
        │   ├── ShelterForm.jsx
        │   └── RerouteModal.jsx
        └── pages/
            ├── VolunteerView.jsx      # Hub stock cards with progress bars and inline Claim Pickup form
            ├── ShelterView.jsx        # Shelter cards with urgency pills and immediate -5/-1/+1/+5 controls
            └── LogisticsLogView.jsx   # Pickups ledger with status transitions, amber alerts & Split & Reroute
```

---

## DynamoDB Data Model

All three tables use single-attribute string partition keys:

| Table | Partition Key | Attributes |
|---|---|---|
| `CollectionPoints` | `pointId` (`S`) | `name`, `location`, `blanketsAvailable`, `jacketsAvailable`, `updatedAt` |
| `Shelters` | `shelterId` (`S`) | `name`, `location`, `blanketsNeeded`, `jacketsNeeded`, `urgency` (`HIGH` \| `MEDIUM` \| `LOW`), `updatedAt` |
| `Pickups` | `pickupId` (`S`) | `volunteerName`, `pointId`, `shelterId`, `itemType` (`blankets` \| `jackets`), `quantity`, `status` (`CLAIMED` \| `IN_TRANSIT` \| `DELIVERED` \| `CANCELLED`), `alertMessage`, `surplusQuantity`, `suggestedTargetShelterId`, `suggestedTargetShelterName`, `note`, `updatedAt` |

---

## Core Concurrency & Logistics Guarantees

1. **Double-Claim Prevention (`POST /claims` or `POST /pickups`)**
   - Executes DynamoDB `transact_write_items` with:
     - `Update` on `CollectionPoints`: `ConditionExpression = attribute_exists(pointId) AND #avail >= :qty`
     - `ConditionCheck` on `Shelters`: `attribute_exists(shelterId)`
     - `Put` on `Pickups`: `ConditionExpression = attribute_not_exists(pickupId)`
   - On `ConditionalCheckFailedException` or `TransactionCanceledException`, the API returns **HTTP `409 Conflict`**. The frontend surfaces a red conflict alert banner, logs the blocked attempt in the Activity Feed, and automatically refreshes live inventory.

2. **Mid-Route Shelter Need Changes & Smart Reroute Suggestions (`PATCH /shelters/{id}/needs`)**
   - Updates `blanketsNeeded` / `jacketsNeeded` (and optional `urgency`), then scans `Pickups` for active `IN_TRANSIT` runs heading to that shelter.
   - Whenever total inbound `IN_TRANSIT` quantity exceeds the updated need, affected `IN_TRANSIT` pickups are flagged in `alertMessage` with a `REROUTE WARNING` and an urgency-ranked recommendation (e.g., `Suggested reroute: North Shelter still needs 6 blankets.`), along with `suggestedTargetShelterId`, `suggestedTargetShelterName`, and `surplusQuantity`.
   - If demand later increases to cover inbound volume, stale reroute alerts and suggestion fields are cleared automatically.

3. **Split & Reroute Surplus (`POST /claims/{id}/reroute`)**
   - Accepts `{ "keepQuantity": <int>, "targetShelterId": "<id>" }` where `0 <= keepQuantity < current quantity` and the pickup is `IN_TRANSIT`.
   - Executes a single atomic `transact_write_items` transaction to verify the target shelter, update the original pickup to `keepQuantity` (or `CANCELLED` if `keepQuantity == 0`) while clearing its alert, and create a new `IN_TRANSIT` pickup for `surplus = current_qty - keepQuantity` assigned to `targetShelterId`.

4. **Safe Status Transitions (`PATCH /claims/{id}/status` or `PATCH /pickups/{pickupId}`)**
   - `CLAIMED → IN_TRANSIT`: Conditionally updates status.
   - `CLAIMED | IN_TRANSIT → CANCELLED`: Atomically marks the pickup `CANCELLED` and restores `quantity` back to `CollectionPoints`.
   - `IN_TRANSIT → DELIVERED`: Atomically marks the pickup `DELIVERED`, clears alert metadata, and decrements `Shelters` need (clamped at `0`).
   - `rerouteShelterId` (on `IN_TRANSIT` pickups): Reassigns the destination shelter atomically and clears alert metadata.

---

## API Reference

| Method & Path | Description |
|---|---|
| `GET /dashboard` | Returns `{ collectionPoints, shelters, pickups }` |
| `POST /claims` | Atomically claims stock and creates a `CLAIMED` pickup (`409` on stock conflict) |
| `PATCH /claims/{id}/status` | Transitions pickup `status` or reassigns via `rerouteShelterId` |
| `POST /claims/{id}/reroute` | Atomically splits `IN_TRANSIT` surplus to another shelter |
| `GET /collection-points` | Lists all collection points |
| `POST /collection-points` | Creates a collection point |
| `PATCH /collection-points/{pointId}` | Updates or restocks a collection point |
| `GET /shelters` | Lists shelters sorted by urgency (`HIGH` → `MEDIUM` → `LOW`) |
| `POST /shelters` | Registers a shelter |
| `PATCH /shelters/{id}/needs` | Updates shelter needs and flags affected `IN_TRANSIT` pickups |
| `GET /pickups` | Lists pickups with optional `status`, `shelterId`, `pointId`, `volunteerName` filters |

All responses include CORS headers (`Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`).

---

## Frontend Views & UX

- **Top KPI Summary Bar**: Displays **Total Blankets Available**, **Total Jackets Available**, **Active Pickups**, and **Open Alerts** with tinted icon badges and a 1-second pulse highlight when stock drops or alerts appear.
- **Volunteer View**: Collection point cards showing tinted `Blankets in Stock` and `Jackets in Stock` mini-cards with progress bars, inline shelter/item/quantity controls, and **Claim Pickup** (with `409 Conflict` banner and auto-refresh).
- **Shelter View**: Urgency-highlighted shelter cards with `HIGH`/`MEDIUM`/`LOW` badges, inbound `IN_TRANSIT` counts, and immediate `-5` / `-1` / `+1` / `+5` adjustment buttons.
- **Live Logistics Log**: Status-filterable pickup table with **Mark In Transit**, **Mark Delivered**, **Reroute**, **Cancel**, muted styling for completed/cancelled rows, amber warning banners on flagged `IN_TRANSIT` pickups, and an inline **Split & Reroute** bar (`Send <keep> here & reroute <surplus> to <Shelter>` with shelter override dropdown).
- **Activity Feed & Cross-Tab Sync**: Timestamped Activity Feed sidebar logging claims, `409` conflicts, need drops, alerts, and splits, synchronized across open browser tabs via `BroadcastChannel` (`blanket-run-sync`).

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
  Upload `backend/dist/blanket_run_api.zip` to a Python 3.12+ Lambda function with handler `lambda_function.lambda_handler` (recommended: `15s` timeout, `256 MB` memory, DynamoDB permissions on `CollectionPoints`, `Shelters`, and `Pickups`) behind an API Gateway HTTP API with CORS enabled and routes `GET /dashboard`, `POST /claims`, `PATCH /claims/{id}/status`, `POST /claims/{id}/reroute`, and `PATCH /shelters/{id}/needs` (or `ANY /{proxy+}`).
- **AWS SAM** (`CreateTables=false` by default to reuse existing DynamoDB tables):
  ```powershell
  sam build --template-file backend/template.yaml
  sam deploy --guided
  ```

### Frontend (AWS Amplify)

Deployed at **https://blanket-run-dev.amplify.app/** with app root `frontend/`, build command `npm run build`, output directory `dist`, and environment variable `VITE_API_BASE_URL` pointing to the API Gateway endpoint.

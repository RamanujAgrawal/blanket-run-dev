# Blanket Run

Full-stack coordination platform for donated blankets and jackets between collection points, volunteers, and shelters.

The repository is cleanly separated into two independent projects:

- **`backend/`** — Python AWS Lambda handlers behind API Gateway (`boto3` + DynamoDB), SAM template (`template.yaml`), standalone Lambda zip packager (`build_zips.py`), local API server (`local_server.py`), and `pytest` + `moto` test suite.
- **`frontend/`** — React + Vite + Tailwind CSS dispatch application.

---

## Backend (`backend/`)

### Data Model (DynamoDB)

- **`CollectionPoints`** (`pointId` PK): `name`, `location`, `blanketsAvailable`, `jacketsAvailable`, `updatedAt`
- **`Shelters`** (`shelterId` PK): `name`, `location`, `blanketsNeeded`, `jacketsNeeded`, `urgency` (`HIGH` | `MEDIUM` | `LOW`), `updatedAt`
- **`Pickups`** (`pickupId` PK): `volunteerName`, `pointId`, `shelterId`, `itemType` (`blankets` | `jackets`), `quantity`, `status` (`CLAIMED` | `IN_TRANSIT` | `DELIVERED` | `CANCELLED`), `alertMessage`, `updatedAt`

### Key Guarantees

- **Double-Claim Prevention (`POST /claims` or `POST /pickups`)**: Uses DynamoDB `transact_write_items` with `ConditionExpression: attribute_exists(pointId) AND #avail >= :qty`. Concurrent or over-capacity claims fail atomically and return **HTTP 409**.
- **Mid-Route Shelter Need Changes (`PATCH /shelters/{id}/needs` or `PATCH /shelters/{shelterId}`)**: Updates shelter requirements and flags active `IN_TRANSIT` pickups heading to that shelter with a reroute warning in `alertMessage` whenever total inbound quantity exceeds the new need.
- **Safe Lifecycle Transitions (`PATCH /claims/{id}/status` or `PATCH /pickups/{pickupId}`)**:
  - `CLAIMED → IN_TRANSIT`
  - `CLAIMED | IN_TRANSIT → CANCELLED` (atomically restores stock to `CollectionPoints`)
  - `IN_TRANSIT → DELIVERED` (atomically decrements `Shelters` need, clamped at `0`)
  - `rerouteShelterId` on `IN_TRANSIT` pickups (reassigns target shelter and clears `alertMessage`)

### Local Setup & Tests

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements-dev.txt
.\.venv\Scripts\pytest.exe
```

### Run Backend Locally Against AWS DynamoDB

```powershell
.\.venv\Scripts\python.exe local_server.py --port 8000
```

Optional starter data:

```powershell
.\.venv\Scripts\python.exe seed.py
```

### Deploy Backend

- **Via AWS SAM** (defaults `CreateTables=false` to reuse existing `CollectionPoints`, `Shelters`, `Pickups` tables):
  ```powershell
  sam build --template-file backend/template.yaml
  sam deploy --guided
  ```
- **Via Standalone Lambda Zips**:
  ```powershell
  python backend/build_zips.py
  ```
  Generates `backend/dist/dashboard.zip`, `backend/dist/collection_points.zip`, `backend/dist/shelters.zip`, and `backend/dist/pickups.zip`.

---

## Frontend (`frontend/`)

```powershell
cd frontend
npm install
npm run dev
```

Set `VITE_API_BASE_URL` in `frontend/.env` to point at your API Gateway stage URL for production builds (`npm run build`), or leave it unset in local development to use Vite's `/api` proxy to `http://127.0.0.1:8000`.

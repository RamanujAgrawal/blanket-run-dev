# Blanket Run — Winter Relief Dispatch

Real-time logistics coordination platform for routing donated blankets and jackets across community supply homes, volunteer drivers, and warming shelters with atomic inventory locking and mid-route rerouting.

**Live Application**: [https://blanket-run-dev.amplifyapp.com](https://blanket-run-dev.amplifyapp.com)

---

## Application Routes

| Route | View | Access | Purpose |
|---|---|---|---|
| `/` | Landing Page | Public | Split hero with isometric 3D city grid visual, feature overview, and navigation to `/dashboard` and `/intake` |
| `/intake` | Community Intake Portal | Public | Open-access submission forms for reporting available donation stock and shelter needs (no login required) |
| `/login` | Volunteer Admin Sign-In | Public | Split-screen Amazon Cognito login with `NEW_PASSWORD_REQUIRED` setup and 2-step Forgot Password recovery |
| `/dashboard` | Dispatch Dashboard | Protected (Cognito JWT) | Live KPI strip, Volunteer View, Shelter View, Live Logistics Log, Activity Feed, and Change Password modal |
| `*` | 404 Page Not Found | Public | Custom fallback route linking back to `/`, `/intake`, and `/login` |

> **Demo Admin Credentials (for testing `/dashboard`)**
>
> - **Email**: `demo@blanketrun.org`
> - **Password**: `DemoPass@2026`
>
> `/intake` is completely public and requires no account or login.

---

## Key Features & Concurrency Highlights

- **Public Community Intake Portal (`/intake`)**: Side-by-side cards for **Supply Home: Report Donations** (`POST /intake/supply`) and **Shelter Home: Request Needs** (`POST /intake/shelter`) with `HIGH` / `MEDIUM` / `LOW` urgency pills and instant confirmation banners.
- **Authenticated Volunteer Dispatch Dashboard (`/dashboard`)**:
  - **KPI Summary Strip**: Colored top-accented cards for **Total Blankets Available**, **Total Jackets Available**, **Active Pickups**, and **Open Alerts** with `tabular-nums` counters and 1-second update flash highlights.
  - **Volunteer View**: 3-column grid of collection point cards featuring live stock status dots (green stocked, amber `< 10`, red `0`), blue/teal progress bars, destination shelter dropdown, and a full-width **Claim Pickup** button.
  - **Shelter View**: Urgency-highlighted shelter cards with inbound `IN_TRANSIT` counts and immediate `-5` / `-1` / `+1` / `+5` need controls (`PATCH /shelters/{id}/needs`).
  - **Live Logistics Log & Activity Feed**: Status-filterable pickup table (`CLAIMED`, `IN_TRANSIT`, `DELIVERED`, `CANCELLED`) paired with a vertical timeline Activity Feed sidebar synchronized across browser tabs via `BroadcastChannel`.
- **Concurrency Protection (`409 Conflict`)**: `POST /claims` executes DynamoDB `transact_write_items` with `ConditionExpression: attribute_exists(pointId) AND #avail >= :qty`. Competing or over-capacity claims fail atomically with HTTP `409 Conflict`; the UI surfaces a red alert banner, logs the blocked attempt, and auto-refreshes live stock.
- **Mid-Route Rerouting & Split Surplus**: When a shelter drops its need below total inbound `IN_TRANSIT` quantity, affected pickups receive an amber `alertMessage` with an urgency-ranked destination suggestion (`suggestedTargetShelterId`, `suggestedTargetShelterName`, `surplusQuantity`). Coordinators can resolve alerts in one click via the **Split & Reroute** bar (`POST /claims/{id}/reroute`), atomically keeping needed items on the original run and creating a new `IN_TRANSIT` pickup for the surplus.
- **Amazon Cognito Authentication Flows**:
  - Email + password sign-in (`USER_PASSWORD_AUTH` with `USER_AUTH` fallback) storing `idToken` (`blanketRunToken`) and `accessToken` (`blanketRunAccessToken`) in `localStorage`.
  - First-time `NEW_PASSWORD_REQUIRED` permanent password challenge flow on `/login`.
  - 2-step **Forgot Password** recovery (`ForgotPasswordCommand` + `ConfirmForgotPasswordCommand`).
  - In-dashboard **Change Password** modal (`ChangePasswordCommand`) accessible from the sticky header.

---

## System Architecture (AWS Serverless)

```text
+-----------------------------------------------------------------------+
|  Browser (React 18 + Vite + Tailwind CSS + Framer Motion)             |
|  Hosted on AWS Amplify (SPA Rewrite: /<*> -> /index.html 200)         |
|   - Public routes: /, /intake, /login, *                              |
|   - Protected route: /dashboard (ProtectedRoute + Bearer idToken)     |
+-------------------+-----------------------------------+---------------+
                    |                                   |
        Auth SDK    |                                   | HTTPS REST/JSON
        (Password,  v                                   v
         Forgot/    +-------------------------+   +-----------------------------+
         Change)    | Amazon Cognito          |   | Amazon API Gateway (HTTP)   |
                    | User Pool (ap-southeast-2)  |  - Public: /intake/*        |
                    +------------+------------+   |  - JWT Authorizer: admin    |
                                 |                |    routes (idToken Bearer)  |
                                 +---- verifies ->+--------------+--------------+
                                                                 |
                                                                 v
                                                  +-----------------------------+
                                                  | AWS Lambda (Python 3.12)    |
                                                  | lambda_function.py router   |
                                                  +--------------+--------------+
                                                                 |
                                                                 v (boto3)
                                                  +-----------------------------+
                                                  | Amazon DynamoDB             |
                                                  |  - CollectionPoints         |
                                                  |  - Shelters                 |
                                                  |  - Pickups                  |
                                                  | (transact_write_items)      |
                                                  +-----------------------------+
```

---

## Project File Architecture

```text
blanket-run-dev/
├── backend/
│   ├── template.yaml                  # AWS SAM API Gateway + Lambda stack
│   ├── seed.py                        # Seeds 3 hubs, 3 shelters, 0 pickups
│   ├── build_zips.py                  # Packages standalone & unified Lambda zips
│   ├── local_server.py                # Local HTTP proxy to lambda_function.py
│   ├── requirements.txt               # Lambda runtime dependencies (boto3)
│   ├── requirements-dev.txt           # Test dependencies (pytest, moto)
│   ├── src/
│   │   ├── lambda_function.py         # Unified API Gateway v1/v2 router
│   │   ├── common/
│   │   │   ├── config.py              # Reads DynamoDB table & CORS env vars
│   │   │   ├── db.py                  # Cached boto3 client, TypeSerializer, pagination
│   │   │   └── http.py                # CORS headers & JSON request helpers
│   │   └── handlers/
│   │       ├── dashboard.py           # GET /dashboard handler
│   │       ├── collection_points.py   # CollectionPoints CRUD handlers
│   │       ├── shelters.py            # Shelters CRUD & mid-route flagging
│   │       ├── pickups.py             # Atomic claims, status & surplus split
│   │       ├── intake.py              # Public supply & shelter intake handlers
│   │       └── seed.py                # Starter dataset seeder logic
│   └── tests/
│       ├── conftest.py                # Moto DynamoDB table fixtures
│       ├── test_dashboard_and_seed.py # Seed, dashboard & router tests
│       ├── test_double_claim.py       # 409 concurrency & cancel-restore tests
│       ├── test_intake.py             # Public /intake/* endpoint tests
│       └── test_midroute_reroute.py   # Reroute alerts & split surplus tests
└── frontend/
    ├── index.html                     # Root HTML entry & page metadata
    ├── package.json                   # Frontend scripts & dependencies
    ├── vite.config.js                 # Vite config, globalThis & /api proxy
    ├── tailwind.config.js             # Tailwind CSS configuration
    ├── postcss.config.js              # PostCSS plugins
    ├── .env.example                   # Frontend environment variable template
    └── src/
        ├── App.jsx                    # BrowserRouter & route definitions
        ├── main.jsx                   # React DOM root mount
        ├── index.css                  # Tailwind directives & flash keyframes
        ├── api/
        │   └── client.js              # Fetch client, Bearer JWT & 401 logout
        ├── lib/
        │   └── auth.js                # AWS SDK v3 Cognito auth helpers
        ├── hooks/
        │   └── useValueFlash.js       # 1-second pulse tracker for live updates
        ├── components/
        │   ├── Navbar.jsx             # Sticky glass header & sliding pill tabs
        │   ├── ProtectedRoute.jsx     # Redirects unauthenticated users to /login
        │   ├── StatsBar.jsx           # 4-card top KPI summary strip
        │   ├── ActivityFeed.jsx       # Vertical timeline event sidebar
        │   ├── ChangePasswordModal.jsx# In-dashboard Cognito password modal
        │   ├── CollectionPointForm.jsx# Create/edit collection point modal
        │   ├── ShelterForm.jsx        # Create/edit shelter modal
        │   ├── RerouteModal.jsx       # Single-pickup destination reroute modal
        │   ├── StatusBadge.jsx        # Pickup status pill with pulsing dot
        │   └── UrgencyBadge.jsx       # HIGH / MEDIUM / LOW urgency pill
        └── pages/
            ├── LandingPage.jsx        # Public / hero & isometric 3D visual
            ├── IntakePage.jsx         # Public /intake community portal
            ├── LoginPage.jsx          # /login Cognito sign-in & password reset
            ├── DashboardPage.jsx      # Protected /dashboard state & sync host
            ├── VolunteerView.jsx      # Hub inventory cards & atomic claims
            ├── ShelterView.jsx        # Shelter demand cards & +/- controls
            ├── LogisticsLogView.jsx   # Pickups table & Split & Reroute bar
            └── NotFoundPage.jsx       # Custom 404 catch-all page
```

---

## API Reference

All endpoints return JSON with CORS headers (`Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`).

| Method | Path | Auth Required | Purpose |
|---|---|---|---|
| `POST` | `/intake/supply` | Public | Submit available blankets/jackets from a supply home into `CollectionPoints` |
| `POST` | `/intake/shelter` | Public | Submit shelter blanket/jacket needs and urgency into `Shelters` |
| `GET` | `/dashboard` | Cognito JWT | Fetch all `CollectionPoints`, urgency-sorted `Shelters`, and `Pickups` |
| `POST` | `/claims` | Cognito JWT | Atomically decrement hub stock and create a `CLAIMED` pickup (`409` on conflict) |
| `PATCH` | `/claims/{id}/status` | Cognito JWT | Transition `status` (`IN_TRANSIT`, `DELIVERED`, `CANCELLED` restoring stock) or `rerouteShelterId` |
| `POST` | `/claims/{id}/reroute` | Cognito JWT | Atomically keep `keepQuantity` on original pickup and split surplus to `targetShelterId` |
| `GET` | `/collection-points` | Cognito JWT | List all collection points |
| `POST` | `/collection-points` | Cognito JWT | Create a collection point |
| `PATCH` | `/collection-points/{pointId}` | Cognito JWT | Update collection point metadata or stock counts |
| `GET` | `/shelters` | Cognito JWT | List shelters sorted by `HIGH` → `MEDIUM` → `LOW` urgency |
| `POST` | `/shelters` | Cognito JWT | Register a shelter |
| `PATCH` | `/shelters/{id}/needs` | Cognito JWT | Update shelter needs and flag affected `IN_TRANSIT` pickups with reroute suggestions |
| `GET` | `/pickups` | Cognito JWT | List pickups with optional `status`, `shelterId`, `pointId`, or `volunteerName` filters |

*(Legacy aliases `POST /pickups`, `PATCH /pickups/{pickupId}`, and `PATCH /shelters/{shelterId}` are also routed in [lambda_function.py](backend/src/lambda_function.py).)*

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 5, React Router (`react-router-dom` v7), Tailwind CSS 3, Framer Motion, Lucide React |
| **Authentication** | Amazon Cognito User Pool (`@aws-sdk/client-cognito-identity-provider`), JWT `idToken` (`Authorization: Bearer`) |
| **Backend & Cloud** | Python 3.12, AWS Lambda, Amazon API Gateway (HTTP API), AWS SAM, AWS Amplify Hosting |
| **Database** | Amazon DynamoDB (`CollectionPoints`, `Shelters`, `Pickups`) with `transact_write_items` & `ConditionExpression`, tested locally with `pytest` & `moto` |

---

## Environment Variables & Local Development Setup

### Frontend Environment Variables (`frontend/.env`)

Create `frontend/.env` from [frontend/.env.example](frontend/.env.example):

```env
VITE_API_BASE_URL=https://<your-api-id>.execute-api.<region>.amazonaws.com
VITE_COGNITO_REGION=<your-aws-region>
VITE_COGNITO_USER_POOL_ID=<your-user-pool-id>
VITE_COGNITO_CLIENT_ID=<your-app-client-id>
```

> Leave `VITE_API_BASE_URL=/api` when running Vite alongside [backend/local_server.py](backend/local_server.py) on port `8000` (proxied automatically in [frontend/vite.config.js](frontend/vite.config.js)).

### Backend Environment Variables (Lambda / Local)

| Variable | Default | Description |
|---|---|---|
| `COLLECTION_POINTS_TABLE` | `CollectionPoints` | DynamoDB table name for collection hubs |
| `SHELTERS_TABLE` | `Shelters` | DynamoDB table name for shelters |
| `PICKUPS_TABLE` | `Pickups` | DynamoDB table name for volunteer pickups |
| `ALLOWED_ORIGIN` | `*` | CORS `Access-Control-Allow-Origin` header value |

### Local Setup Commands

1. **Clone the repository**
   ```bash
   git clone https://github.com/RamanujAgrawal/blanket-run-dev.git
   cd blanket-run-dev
   ```

2. **Install & run the frontend**
   ```bash
   cd frontend
   npm install
   cp .env.example .env   # Fill in your API Gateway and Cognito values
   npm run dev
   ```
   Build for production:
   ```bash
   npm run build
   ```

3. **Run backend tests & local API server (optional)**
   ```bash
   cd backend
   python -m venv .venv
   # Windows PowerShell: .\.venv\Scripts\pip.exe install -r requirements-dev.txt
   # macOS/Linux:        ./.venv/bin/pip install -r requirements-dev.txt
   ./.venv/bin/pytest tests -v
   ./.venv/bin/python seed.py
   ./.venv/bin/python local_server.py --port 8000
   ```

4. **Package Lambda deployment archives**
   ```bash
   python backend/build_zips.py
   ```
   Generates `backend/dist/blanket_run_api.zip` (unified `lambda_function.lambda_handler` bundle) and individual handler archives.

---

## Deployment Notes (AWS Amplify)

- **App Root**: Set monorepo app root to `frontend/` (build command: `npm run build`, output directory: `dist`).
- **Environment Variables**: Add `VITE_API_BASE_URL`, `VITE_COGNITO_REGION`, `VITE_COGNITO_USER_POOL_ID`, and `VITE_COGNITO_CLIENT_ID` in **Amplify Console → App settings → Environment variables**.
- **SPA Rewrite Rule**: Under **Hosting → Rewrites and redirects**, add a rewrite rule so client-side routes (`/intake`, `/login`, `/dashboard`) resolve cleanly on refresh without a static 404:
  - **Source address**: `/<*>`
  - **Target address**: `/index.html`
  - **Type**: `200 (Rewrite)`

---

## Author & Acknowledgements

Built by **Ramanuj Agrawal** ([https://github.com/RamanujAgrawal](https://github.com/RamanujAgrawal)).

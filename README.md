# Spotter — Weather-Aware Truck Routing

A full-stack web application that helps a truck driver choose the safest highway route based on **ETA-synced weather conditions, cargo load weight, and travel time**.

Built with **React 19 + TypeScript + Vite + Material UI + MapLibre GL + Three.js** (frontend) and **Django 6 + Django REST Framework + Gunicorn** (backend).

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (Vercel — React 19 + Vite + MUI)"]
        Home["Homepage ('/')<br/>Full-bleed Preview Map +<br/>3D DOT Truck Rig (Three.js)"]
        Routes["Dispatch View ('/routes?...')<br/>Floating Panel + MUI Tables +<br/>0–48h Cached Scrubber"]
        MapGL["MapLibre GL WebGL<br/>Risk-colored segments, Heatmap,<br/>Wind Flow & 3D Flyover"]
        TQ["TanStack Query + Axios"]
    end

    subgraph Backend["Backend API (Render — Gunicorn + Django 6 + DRF)"]
        Views["DRF Views & Serializers<br/>/api/health/ | /api/routes/ | /api/heatmap/"]
        Planner["planner.py<br/>Orchestrator & Ranker"]
        Routing["routing.py<br/>Geocode & 3-Route Builder"]
        Checkpoint["checkpoint.py<br/>Haversine ETA Resampling"]
        Weather["weather.py<br/>Batched Fetcher + Grid Cache"]
        Risk["risk.py<br/>PDF Rules, Load Overrides &<br/>High-Profile Advisory"]
        Heatmap["heatmap.py<br/>5x7 Corridor Grid (0–48h)"]
        Cache[("In-Memory Cache<br/>weather:lat:lng:YYYYMMDDHH<br/>TTL: 1 hour")]
    end

    subgraph External["External Free Public Services (No API Keys)"]
        Nominatim["Nominatim / OSM<br/>Geocoding (10s timeout)"]
        OSRM["OSRM Public API<br/>3 Driving Routes (12s timeout)"]
        OpenMeteo["Open-Meteo /v1/forecast<br/>Batched Weather (12s timeout)"]
        OFM["OpenFreeMap Liberty<br/>Vector Map Tiles"]
    end

    Home --> TQ
    Routes --> TQ
    Routes --> MapGL
    MapGL -->|Vector tiles| OFM
    TQ -->|HTTPS JSON| Views

    Views --> Planner
    Views --> Heatmap
    Planner --> Routing
    Planner --> Checkpoint
    Planner --> Weather
    Planner --> Risk
    Planner --> Heatmap
    Heatmap --> Weather
    Heatmap --> Risk

    Weather <--> Cache
    Routing --> Nominatim
    Routing --> OSRM
    Weather --> OpenMeteo
```

---

## End-to-End Workflow

```mermaid
sequenceDiagram
    actor Driver
    participant FE as React App (Vercel)
    participant API as Django DRF (Render)
    participant NOM as Nominatim
    participant OSRM as OSRM
    participant OM as Open-Meteo

    Driver->>FE: Enter origin, destination, departure,<br/>load weight, trailer length & interval (10/25/50 mi)
    Driver->>FE: Click "Analyze 3 Routes"
    FE->>API: POST /api/routes/ (validated by DRF serializer)
    API->>NOM: Geocode origin & destination
    API->>OSRM: Fetch up to 3 highway routes (+ sane bypasses)
    API->>API: Interpolate checkpoints every 10 / 25 / 50 mi using ETA
    API->>OM: Batched forecast fetch (45 coords/batch, ~1 km cache)
    API->>API: Score risk + load overrides + 0–48h heatmap + freshness
    API-->>FE: 3 ranked routes, checkpoints, heatmapSlices, fetchedAtIso
    Driver->>FE: Scrub 0–48h slider (zero extra API calls — cached slices)
    Driver->>FE: Click checkpoint dot or row (synced popup + ETA shift)
```

---

## Key Features

- **Immersive Homepage (`/`)**: Full-bleed MapLibre GL preview map with an animated `A → B` corridor arc trace and gliding dispatch beacon, floating Material UI bottom command dock, and a frameless **DOT-accurate 3D Class 8 truck rig** (`Three.js`) that dynamically scales trailer length (`28–60 ft`), switches axle/tire configs (`10 / 14 / 18 / 22-Wheeler`), and squats with cargo load (`5k–48k lb`).
- **Floating Dispatch Workspace (`/routes?...`)**: Shareable URL query parameters hydrate the exact trip, load weight, trailer length, and interval on reload. Fresh searches smoothly crossfade into the target corridor preview map while stage-labeled progress runs inside the floating panel.
- **Explainable Recommendation & Comparison**:
  - Concrete winner rationale, **first/peak hazard location & ETA**, and explicit disclaimer (*"Best candidate reflects lowest modeled risk among returned routes — not a safety guarantee."*).
  - Route rows show arrival **`ETA`**, **miles by risk (`L / M / H / S / NT`)**, **`avg` risk**, **`NO TRAVEL` status**, **data completeness (`known/total`)**, and **forecast freshness (`Updated HH:MM`)**.
- **Risk-Colored Map, Heatmap & `0–48h` Scrubber**: Risk-colored highway segments along the active route, toggleable WebGL heatmap + legend + active alert count, animated route flow dashes, `3D Flyover` camera tour, live wind flow streamlines, synced checkpoint popups with **cross-route ETA time-shift comparisons**, and a cached `0–48h` slider showing `CACHED` vs `UNAVAILABLE`.
- **Non-Scoring High-Profile Advisory**: Flags `≥53 ft` trailers in `≥25 mph` crosswinds (extra callout for `<20,000 lb` light loads) as an informational advisory without altering official Spotter PDF risk scores.
- **Risk Rules Matrix (`/rules` & drawer)**: Live threshold matrix highlighting active load-weight escalation rules.

---

## Risk & Load Rules (Spotter Specification)

| Condition | Low | Moderate | High | Severe | No Travel |
|-----------|-----|----------|------|--------|-----------|
| **Wind (mph)** | `<25` | `25–34` | `35–44` | `45–54` | `≥55` |
| **Rain (in/hr)** | `<0.10` | `0.10–0.25` | `0.25–0.50` | `0.50–1.00` | `>1.00` |
| **Snow (in/hr)** | `<0.5` | `0.5–1.0` | `1.0–2.0` | `2.0–3.0` | `>3.0` |

**Load Weight Overrides**
- `≥55 mph` → **No Travel** for any load
- `45–54 mph` + `>30,000 lb` → **No Travel**
- `35–44 mph` + `>40,000 lb` → **Severe**

**Route Recommendation Priority**
1. Fewest `No Travel` miles (hard safety gate)
2. Fewest `Severe` miles
3. Fewest `High` miles
4. Lowest average risk score across checkpoints (`segment_miles`-weighted)
5. Shortest travel time

*Note: `truckLengthFt` drives the 3D chassis/axle visualization, side wind profile (`≈ length × 8.5 sq ft`), and the non-scoring high-profile wind advisory while keeping risk scores strictly aligned with the Spotter PDF rules.*

---

## Local Setup

### Prerequisites

- Python 3.11+
- Node.js 18+
- npm 9+

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env
# Edit .env and set a SECRET_KEY value

python manage.py migrate
python manage.py runserver
```

Backend runs at **http://localhost:8000**

### Frontend

```bash
cd frontend
npm install

cp .env.example .env

npm run dev
```

Frontend runs at **http://localhost:5173**

---

## Running Checks & Tests

### Backend

```bash
cd backend
source .venv/bin/activate
pytest -v                       # 34 tests (thresholds, load overrides, advisory, tie-breaking, ETA, API contracts)
black --check api config
isort --check api config
```

### Frontend

```bash
cd frontend
npm run build                   # TypeScript check + production Vite build
npm test                        # 37 Vitest tests (exact risk boundaries + App render)
npm run lint                    # oxlint (0 warnings, 0 errors)
```

---

## API Endpoints

| Method | Path | Status | Description |
|--------|------|--------|-------------|
| `GET` | `/api/health/` | ✅ Live | Health check — returns `{"status": "ok"}` |
| `POST` | `/api/routes/` | ✅ Live | Geocodes endpoints, returns 3 ranked routes, ETA checkpoints, 49 hourly heatmap slices (`0–48h`), and `fetchedAtIso` |
| `POST` | `/api/heatmap/` | ✅ Live | Computes risk-scored `0–48h` weather heatmap grid for supplied coordinates |

All API errors return a consistent JSON envelope: `{"error": {"code": "...", "message": "..."}}`.

---

## Production Deployment

| Layer | Platform | Config File | Required Environment Variables |
|-------|----------|-------------|--------------------------------|
| **Backend** | **Render** (`rootDir: backend`) | [render.yaml](render.yaml) | `SECRET_KEY`, `DEBUG=False`, `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` |
| **Frontend** | **Vercel** (`rootDir: frontend`) | [frontend/vercel.json](frontend/vercel.json) | `VITE_API_BASE_URL=https://<render-api>/api` |

- `backend/config/settings.py` automatically appends `RENDER_EXTERNAL_HOSTNAME` to `ALLOWED_HOSTS` and strips whitespace from comma-separated host/CORS lists.
- `frontend/vercel.json` rewrites `/(.*) → /index.html` so refreshing or sharing `/routes?...` and `/rules` works cleanly.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, TypeScript, Vite, Material UI (`@mui/material`), React Router, TanStack Query, Framer Motion, Axios, Lucide |
| Maps & 3D | MapLibre GL (OpenFreeMap Liberty vector tiles — no key required), Three.js (procedural Class 8 rig) |
| Backend | Django 6, Django REST Framework, `django-cors-headers`, `python-dotenv`, `requests`, `gunicorn` |
| Routing & Geocoding | OSRM public API (3 drivable routes + sanity-checked highway bypasses), Nominatim / OSM |
| Weather | Open-Meteo `/v1/forecast` (batched coordinates, `~1 km` grid cache) |
| Testing & Quality | `pytest` + `pytest-django`, `black`, `isort` (backend); `vitest` + Testing Library, `oxlint` (frontend) |

---

## Project Structure

```
spotter-assessment/
├── backend/
│   ├── config/                   # Django settings, JSON error handlers, root urls
│   ├── api/
│   │   ├── services/             # errors, risk, checkpoint, routing, weather, heatmap, planner
│   │   ├── tests/                # test_health.py, test_risk.py, test_checkpoint.py
│   │   ├── serializers.py        # DRF request validation contracts
│   │   ├── views.py              # Thin APIView dispatchers
│   │   └── urls.py
│   ├── requirements.txt
│   ├── pyproject.toml
│   └── pytest.ini
├── frontend/
│   ├── src/
│   │   ├── api/                  # Axios client & route dispatch adapter
│   │   ├── components/           # TruckSetupScreen, TruckRig3D, PreviewCorridorMap, CorridorMap3D,
│   │   │                         # DispatchTopBar, RouteComparisonTable, CheckpointDataTable,
│   │   │                         # ForecastTimelineBar, RouteComputeProgress, RiskRulesModal
│   │   ├── data/                 # Freight hubs, demo corridor presets & offline fallback
│   │   ├── hooks/                # TanStack Query hooks
│   │   ├── lib/                  # riskEngine, riskColors, driverAdvice, rigConfig, media
│   │   ├── types/                # Strict TypeScript API contracts
│   │   ├── theme.ts              # Zero-gradient Material UI theme
│   │   └── App.tsx               # React Router (/, /routes, /rules)
│   ├── vercel.json               # SPA rewrite rules
│   └── vite.config.ts
├── render.yaml                   # Render backend deployment blueprint
└── README.md
```

---

## Known Limitations (Public Free APIs)

- **OSRM routing profile**: Uses standard road/car routing speeds rather than commercial truck-restricted routing (no bridge height limits, hazmat restrictions, or HOS driving-break scheduling).
- **Open-Meteo forecast horizon**: Covers roughly ~16 days ahead; departure dates beyond the available forecast window surface `unknown` checkpoints and `UNAVAILABLE` on the `0–48h` slider rather than skipping data silently.
- **Shared-highway time shifting**: Two routes traversing the same milepost can legitimately display different weather when their ETAs differ by hours — surfaced directly in each popup's `SAME HIGHWAY ON OTHER ROUTES (ETA SHIFT)` comparison block.
- **No persistence or auth**: Stateless route computation per the assessment scope (only short-lived in-memory weather caching is used).

---

## License

Licensed under the [GNU General Public License v3.0 (GPL-3.0)](LICENSE).

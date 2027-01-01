# Spotter — Weather-Aware Truck Routing

> **⚠️ Backend cold-start notice**
> The backend is hosted on Render's free tier, which spins down after inactivity.
> The first request after a period of inactivity may take **up to 30 seconds** to respond while the server wakes up.
> The frontend will display a "Checking API…" status during this time and automatically switch to live mode once the backend responds.
> Subsequent requests within the same session are fast.

A full-stack web application that helps a truck driver choose the safest highway route based on **ETA-synced weather conditions, cargo load weight, and travel time**.

Built with **React 19 + TypeScript + Vite + Material UI + MapLibre GL + Three.js** (frontend) and **Django 6 + Django REST Framework** (backend).

---

## Architecture

```
Browser (React :5173)  ←→  Django REST API (:8000)  ←→  External APIs (no API keys required)
                                                          ├─ Nominatim   (geocoding)
                                                          ├─ OSRM        (3 route alternatives)
                                                          └─ Open-Meteo  (batched 48–72h weather)
```

The Django backend orchestrates geocoding, generates 3 real drivable highway route options, samples checkpoints every `10 / 25 / 50` miles using the truck's **estimated arrival time** (`departure + proportional travel time`), fetches weather via **batched, grid-cached** Open-Meteo requests, applies the Spotter PDF risk and load-weight override rules, ranks routes deterministically, and returns a 0–48 hour corridor heatmap.

---

## Key Features

- **Immersive Homepage (`/`)**: Full-bleed MapLibre GL preview map with an animated `A → B` corridor arc trace and gliding dispatch beacon, floating Material UI bottom command dock, and a frameless **DOT-accurate 3D Class 8 truck rig** (`Three.js`) that dynamically scales trailer length (`28–60 ft`), switches real axle/tire configurations (`10 / 14 / 18 / 22-Wheeler`), and reacts to cargo weight (`5k–48k lb`).
- **Dispatch Radar Workspace (`/routes?...`)**: Shareable URL query parameters hydrate the exact trip, load weight, trailer length, and interval on refresh. Features a plain-English driver verdict banner (`ROLL / CAUTION / REROUTE / HOLD`), dense route comparison list, sticky-header checkpoint hazard table (`Hazards` / `All`), animated route flow dashes, `3D Flyover` camera tour, live wind flow streamlines, radar rings, and a **0–48 hour forecast heatmap slider** with playback.
- **Cross-Route ETA Time-Shift Comparison**: Clicking any checkpoint popup on a shared highway stretch displays nearby checkpoint readings on alternate routes with exact hour deltas (e.g., `12h earlier` / `26.3h later`) so drivers see why weather differs when arrival times differ.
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
4. Lowest average risk score across checkpoints
5. Shortest travel time

*Note: `truckLengthFt` drives the realistic 3D chassis/axle visualization and side wind profile (`≈ length × 8.5 sq ft`), while the deterministic scoring engine strictly enforces the official Spotter PDF thresholds above.*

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
pytest -v                       # 33 tests (thresholds, load overrides, tie-breaking, ETA math, API contracts)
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
| `POST` | `/api/routes/` | ✅ Live | Geocodes endpoints, returns 3 ranked routes, ETA checkpoints, and 49 hourly heatmap slices (`0–48h`) |
| `POST` | `/api/heatmap/` | ✅ Live | Computes risk-scored `0–48h` weather heatmap grid for supplied coordinates |

All API errors return a consistent JSON envelope: `{"error": {"code": "...", "message": "..."}}`.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, TypeScript, Vite, Material UI (`@mui/material`), React Router, TanStack Query, Framer Motion, Axios, Lucide |
| Maps & 3D | MapLibre GL (OpenFreeMap Liberty vector tiles — no key required), Three.js (procedural Class 8 rig) |
| Backend | Django 6, Django REST Framework, `django-cors-headers`, `python-dotenv`, `requests` |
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
│   │   ├── data/                 # Freight hubs & quick corridor presets
│   │   ├── hooks/                # TanStack Query hooks
│   │   ├── lib/                  # riskEngine, riskColors, driverAdvice, rigConfig, media
│   │   ├── types/                # Strict TypeScript API contracts
│   │   ├── theme.ts              # Zero-gradient Material UI theme
│   │   └── App.tsx               # React Router (/, /routes, /rules)
│   └── vite.config.ts
└── README.md
```

---

## Known Limitations (Public Free APIs)

- **OSRM routing profile**: Uses standard road/car routing profiles rather than commercial truck-restricted routing (no bridge height limits, hazmat restrictions, or HOS driving-break scheduling).
- **Open-Meteo forecast horizon**: Covers roughly ~16 days ahead; departure dates beyond the available forecast window surface `unknown` risk checkpoints rather than skipping data silently.
- **No persistence or auth**: Stateless route computation per the assessment scope (only short-lived in-memory weather caching is used).

# Weather-Aware Truck Routing

A full-stack web app that helps a truck driver choose the safest route based on weather conditions, load weight, and travel time.

Built with **React + Vite** (frontend) and **Django + Django REST Framework** (backend).

---

## Architecture

```
Browser (React :5173)  ←→  Django REST API (:8000)  ←→  External APIs
                                                          ├─ OpenRouteService  (routing)
                                                          ├─ Open-Meteo        (weather)
                                                          └─ Nominatim         (geocoding)
```

The Django backend acts as an orchestration layer: it geocodes origin/destination, fetches 3 route alternatives, samples weather at checkpoints using ETA-adjusted timestamps, applies risk rules, and returns ranked routes to the frontend.

All third-party services are **free with no API keys** required at this stage.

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

# Create your local .env from the example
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

# Create your local .env from the example
cp .env.example .env

npm run dev
```

Frontend runs at **http://localhost:5173**

---

## Running Tests

### Backend

```bash
cd backend
source .venv/bin/activate
pytest -v
```

### Frontend

```bash
cd frontend
npm test
```

---

## API Endpoints

| Method | Path | Status | Description |
|--------|------|--------|-------------|
| GET | `/api/health/` | ✅ Live | Health check — returns `{"status": "ok"}` |
| POST | `/api/routes/` | 🔧 Stub | Generate 3 route alternatives with risk scoring |
| POST | `/api/heatmap/` | 🔧 Stub | Weather heatmap data along trip corridor |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, TypeScript, Axios |
| Backend | Django 6, Django REST Framework, python-dotenv |
| Routing | OpenRouteService (free tier) |
| Weather | Open-Meteo (free, no key) |
| Geocoding | Nominatim / OpenStreetMap (free) |
| Map | Leaflet + react-leaflet *(coming soon)* |
| Testing | pytest + pytest-django (backend), Vitest + Testing Library (frontend) |

---

## Project Structure

```
spotter-assessment/
├── backend/
│   ├── config/          # Django project (settings, urls, wsgi)
│   ├── api/             # Main app (views, urls, tests)
│   ├── requirements.txt
│   ├── pytest.ini
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api/         # Axios client
│   │   ├── App.tsx
│   │   └── App.test.tsx
│   ├── vite.config.ts
│   └── .env.example
└── README.md
```

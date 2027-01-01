# Design Document — Repository Setup

## Overview

This document covers the initial repository scaffold for the **Weather-Aware Truck Routing** application. The goal is a working monorepo with a Django REST API backend and a Vite + React + TypeScript frontend, wired together with CORS, runnable locally in a single terminal session, and ready for feature development.

The setup must produce a verifiable baseline: a `/api/health/` endpoint that returns `{"status": "ok"}` and a React app at `localhost:5173` that renders without errors.

### Key Decisions

| Decision | Choice | Reason |
|---|---|---|
| Repo structure | Monorepo — `backend/` + `frontend/` at root | Single repo simplifies CI and the assessment submission |
| Backend framework | Django 5.x + Django REST Framework 3.x | Required by the assessment |
| Frontend tooling | Vite 5 + React 18 + TypeScript | Faster DX than CRA; TypeScript prevents runtime type errors in routing/risk logic |
| Python env | `venv` at `backend/.venv` | Portable, no global pollution |
| Node package manager | `npm` | Universal availability; no extra tooling required |
| CORS | `django-cors-headers` | Allows React dev server (`localhost:5173`) to call Django (`localhost:8000`) |
| Environment variables | `.env` files (backend uses `python-dotenv`, frontend uses Vite's built-in `import.meta.env`) | Keeps secrets out of source; `.env.example` committed, `.env` gitignored |
| API base path | `/api/` prefix for all backend endpoints | Clean separation; frontend proxies or calls `http://localhost:8000/api/` |
| Code style | `black` + `isort` (backend), `eslint` + `prettier` (frontend) | Consistent formatting from day one |

---

## Architecture

### High-Level System Diagram

```mermaid
graph TD
    subgraph Browser
        UI[React App<br/>Vite Dev Server :5173]
    end

    subgraph Backend
        DRF[Django REST Framework<br/>:8000]
        Health[/api/health/]
        Routes[/api/routes/]
        Heatmap[/api/heatmap/]
    end

    subgraph External APIs  
        ORS[OpenRouteService<br/>Routing]
        OM[Open-Meteo<br/>Weather]
        NOM[Nominatim<br/>Geocoding]
    end

    UI -->|HTTP JSON| DRF
    DRF --> Health
    DRF --> Routes
    DRF --> Heatmap
    Routes -->|geocode| NOM
    Routes -->|3 alternatives| ORS
    Routes -->|forecast at ETA| OM
    Heatmap -->|forecast corridor| OM
```

At setup time, only the **Health** endpoint is wired. Routes and Heatmap are stubbed (return `501 Not Implemented`) so the URL configuration and app structure are already in place for subsequent tasks.

### Repository Layout

```
spotter-assessment/
├── backend/
│   ├── .venv/                  # gitignored
│   ├── manage.py
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   ├── .env.example
│   ├── .env                    # gitignored
│   ├── config/                 # Django project package
│   │   ├── __init__.py
│   │   ├── settings.py
│   │   ├── urls.py
│   │   └── wsgi.py
│   └── api/                    # Main Django app
│       ├── __init__.py
│       ├── urls.py
│       ├── views.py
│       └── tests/
│           ├── __init__.py
│           └── test_health.py
├── frontend/
│   ├── node_modules/           # gitignored
│   ├── public/
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── App.css
│   │   └── api/
│   │       └── client.ts       # Axios base instance
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── .env.example
├── .gitignore
└── README.md
```

---

## Components and Interfaces

### Backend Components

#### `config/settings.py`

Controls Django configuration. The key additions over a default Django project are:

- `INSTALLED_APPS`: adds `rest_framework`, `corsheaders`, `api`
- `MIDDLEWARE`: inserts `CorsMiddleware` before `CommonMiddleware`
- `CORS_ALLOWED_ORIGINS`: reads from env, defaults to `["http://localhost:5173"]`
- `REST_FRAMEWORK`: default renderer is `JSONRenderer`; default parser is `JSONParser`
- `SECRET_KEY`: read from `env('SECRET_KEY')` — never hardcoded
- `DEBUG`: read from `env('DEBUG', default=True)` — False in production

#### `config/urls.py`

```python
urlpatterns = [
    path("api/", include("api.urls")),
]
```

#### `api/urls.py`

```python
urlpatterns = [
    path("health/",  views.health_check,  name="health-check"),
    path("routes/",  views.routes_stub,   name="routes"),
    path("heatmap/", views.heatmap_stub,  name="heatmap"),
]
```

#### `api/views.py`

```python
@api_view(["GET"])
def health_check(request):
    return Response({"status": "ok"})

@api_view(["POST"])
def routes_stub(request):
    return Response({"detail": "Not implemented"}, status=501)

@api_view(["POST"])
def heatmap_stub(request):
    return Response({"detail": "Not implemented"}, status=501)
```

### Frontend Components

#### `src/api/client.ts`

```typescript
import axios from "axios";

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api",
  headers: { "Content-Type": "application/json" },
});

export default apiClient;
```

#### `src/App.tsx`

Renders a placeholder heading and a connectivity check: on mount, calls `GET /api/health/` and shows "Backend connected ✓" or an error banner. This validates the full browser → Django CORS chain during setup.

#### `vite.config.ts`

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Optional dev proxy — alternative to CORS for local dev
    // proxy: { "/api": "http://localhost:8000" },
  },
});
```

CORS is handled server-side via `django-cors-headers` rather than the Vite proxy, so both approaches work. CORS is the production-compatible default; the proxy comment is left as a documented option.

---

## Data Models

No database models are introduced at this stage. Django's default SQLite database is configured (adequate for development). The ORM is available for future tasks that may need caching or request logging.

The only contract at this stage is the health endpoint response shape:

```typescript
// GET /api/health/
interface HealthResponse {
  status: "ok";
}
```

---

## Error Handling

| Scenario | Backend Behavior | Frontend Behavior |
|---|---|---|
| Django not running | — | App shows "Backend unreachable" banner; does not crash |
| CORS misconfiguration | Django returns 403 | Browser console shows CORS error; App shows generic error banner |
| Unknown route | Django returns 404 via DRF | Not applicable at setup stage |
| `.env` missing `SECRET_KEY` | `settings.py` raises `ImproperlyConfigured` at startup | Django refuses to start; error is visible in terminal |

---

## Testing Strategy

### Backend

- **Framework:** `pytest` + `pytest-django`
- **Test file:** `backend/api/tests/test_health.py`
- **Coverage:** Health endpoint returns HTTP 200 with `{"status": "ok"}`; stub endpoints return HTTP 501

```python
# test_health.py
def test_health_check_returns_ok(client):
    response = client.get("/api/health/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}

def test_routes_stub_returns_501(client):
    response = client.post("/api/routes/", {}, content_type="application/json")
    assert response.status_code == 501

def test_heatmap_stub_returns_501(client):
    response = client.post("/api/heatmap/", {}, content_type="application/json")
    assert response.status_code == 501
```

### Frontend

- **Framework:** Vitest + React Testing Library
- **Test:** `App.tsx` renders without crashing (smoke test)
- **Coverage:** API client is configured with the correct base URL

Property-based testing is **not applicable** at this stage — the setup phase has no algorithmic logic. The appropriate strategy is example-based smoke tests confirming the scaffold is wired correctly.

---

## Correctness Properties

---

### Property 1: Health Endpoint Stability

For any valid HTTP GET request to `/api/health/`, the response status is always 200 and the body always equals `{"status": "ok"}`, regardless of request headers or query parameters.

Note: Property-based testing does not apply beyond this single invariant at the setup stage — the scaffold has no algorithmic transformations. The testing strategy above (smoke + example tests) covers the remaining setup criteria.

**Validates: Requirements 1.1, 4.1**

---

## Low-Level Design

### Step-by-Step Bootstrap Sequence

#### 1. Root `.gitignore`

Ignores: `backend/.venv/`, `backend/.env`, `frontend/node_modules/`, `frontend/.env`, `__pycache__/`, `*.pyc`, `dist/`, `.DS_Store`.

#### 2. Backend Bootstrap

```bash
# From workspace root
python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install django djangorestframework django-cors-headers python-dotenv pytest pytest-django
pip freeze > backend/requirements.txt

# Dev-only tools
pip install black isort
pip freeze > backend/requirements-dev.txt  # or manage separately

django-admin startproject config backend
cd backend
python manage.py startapp api
```

`settings.py` must be edited to add `rest_framework`, `corsheaders`, `api` to `INSTALLED_APPS` and `corsheaders.middleware.CorsMiddleware` to `MIDDLEWARE`.

#### 3. Environment Files

`backend/.env.example`:
```
SECRET_KEY=your-secret-key-here
DEBUG=True
CORS_ALLOWED_ORIGINS=http://localhost:5173
```

`backend/.env` (created by developer, gitignored):
```
SECRET_KEY=django-insecure-change-me-for-dev
DEBUG=True
CORS_ALLOWED_ORIGINS=http://localhost:5173
```

`settings.py` reads these via:
```python
from pathlib import Path
import os
from dotenv import load_dotenv

load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.environ.get("SECRET_KEY", "django-insecure-fallback-for-tests-only")
DEBUG = os.environ.get("DEBUG", "True") == "True"
CORS_ALLOWED_ORIGINS = os.environ.get(
    "CORS_ALLOWED_ORIGINS", "http://localhost:5173"
).split(",")
```

#### 4. pytest Configuration

`backend/pytest.ini`:
```ini
[pytest]
DJANGO_SETTINGS_MODULE = config.settings
python_files = tests/test_*.py
```

#### 5. Frontend Bootstrap

```bash
# From workspace root
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm install axios
npm install -D vitest @testing-library/react @testing-library/jest-dom @vitest/ui jsdom
```

`frontend/.env.example`:
```
VITE_API_BASE_URL=http://localhost:8000/api
```

`vite.config.ts` — add `test` block for Vitest:
```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/setupTests.ts",
  },
});
```

`src/setupTests.ts`:
```typescript
import "@testing-library/jest-dom";
```

#### 6. README

`README.md` at the workspace root covers:

- Project summary (one paragraph)
- Local setup instructions (backend + frontend, step by step)
- Running tests (`pytest` for backend, `npm test` for frontend)
- Architecture overview (one-paragraph + diagram reference)
- Third-party services used (ORS, Open-Meteo, Nominatim — all free, no API keys at setup stage)

#### 7. Verification Checklist

After setup, these must all pass:

- [ ] `cd backend && python manage.py check` exits 0
- [ ] `cd backend && pytest` — 3 tests pass
- [ ] `curl http://localhost:8000/api/health/` → `{"status": "ok"}`
- [ ] `cd frontend && npm run build` exits 0 (no TypeScript errors)
- [ ] `cd frontend && npm test` — smoke test passes
- [ ] Browser opens `http://localhost:5173` → page renders, "Backend connected ✓" visible

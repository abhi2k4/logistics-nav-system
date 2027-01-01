# Implementation Plan

## Overview

Bootstrap the Weather-Aware Truck Routing monorepo. At the end of these tasks, `pytest` passes on the backend, `npm test` passes on the frontend, `GET /api/health/` returns `{"status": "ok"}`, and the React app renders at `localhost:5173` showing a live health-check confirmation.

Tasks run in order; each task depends on the one before it.

## Tasks

- [ ] 1. Initialise the repository and root-level files
  - Create root `.gitignore` excluding `.venv/`, `node_modules/`, `*.pyc`, `__pycache__/`, `.env`, `dist/`, `.DS_Store`
  - Create a placeholder `README.md` at the repository root (to be filled in Task 6)
  - _Requirements: 3.1, 3.2_

- [ ] 2. Bootstrap the Django backend
  - Create `backend/` directory
  - Set up Python virtual environment at `backend/.venv`
  - Install runtime dependencies: `django`, `djangorestframework`, `django-cors-headers`, `python-dotenv`
  - Install dev dependencies: `black`, `isort`, `pytest`, `pytest-django`
  - Run `django-admin startproject config backend` to create the Django project
  - Run `python manage.py startapp api` inside `backend/` to create the API app
  - Generate `backend/requirements.txt` and `backend/requirements-dev.txt` via `pip freeze`
  - _Requirements: 1.6_

- [ ] 3. Configure Django settings, URLs, and views
  - Edit `backend/config/settings.py`:
    - Load `SECRET_KEY`, `DEBUG`, `CORS_ALLOWED_ORIGINS` from `.env` via `python-dotenv`
    - Add `rest_framework`, `corsheaders`, `api` to `INSTALLED_APPS`
    - Add `CorsMiddleware` before `CommonMiddleware` in `MIDDLEWARE`
    - Set `REST_FRAMEWORK` defaults (JSON renderer/parser)
    - Raise `ImproperlyConfigured` if `SECRET_KEY` is absent
  - Create `backend/.env.example` with `SECRET_KEY`, `DEBUG`, `CORS_ALLOWED_ORIGINS` keys
  - Create `backend/.env` (gitignored) with safe dev values
  - Edit `backend/config/urls.py` to include `api.urls` under `api/`
  - Create `backend/api/urls.py` with routes for `health/`, `routes/`, `heatmap/`
  - Create `backend/api/views.py` with `health_check` (200), `routes_stub` (501), `heatmap_stub` (501)
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.7_

- [ ] 4. Add pytest configuration and backend tests
  - Create `backend/pytest.ini` setting `DJANGO_SETTINGS_MODULE = config.settings`
  - Create `backend/api/tests/__init__.py`
  - Create `backend/api/tests/test_health.py` with three tests:
    - `test_health_check_returns_ok` — asserts HTTP 200 and `{"status": "ok"}`
    - `test_routes_stub_returns_501` — asserts HTTP 501
    - `test_heatmap_stub_returns_501` — asserts HTTP 501
  - Run `pytest` from `backend/` and confirm all three tests pass
  - _Requirements: 4.1, 4.2, 4.3_

- [ ] 5. Bootstrap the React frontend
  - Scaffold with `npm create vite@latest frontend -- --template react-ts`
  - Install runtime dependency: `axios`
  - Install dev dependencies: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@vitest/ui`, `jsdom`
  - Install code quality tools: `eslint`, `prettier`, `eslint-config-prettier`
  - Create `frontend/.env.example` with `VITE_API_BASE_URL=http://localhost:8000/api`
  - Create `frontend/.env` (gitignored) with the same value
  - _Requirements: 2.4, 2.5, 3.2_

- [ ] 6. Implement the API client and App health-check UI
  - Create `frontend/src/api/client.ts` — Axios instance with `baseURL` from `VITE_API_BASE_URL`
  - Edit `frontend/src/App.tsx` to call `GET /api/health/` on mount and render:
    - "Backend connected ✓" on success
    - An error banner (non-crashing) on failure
  - Create `frontend/src/setupTests.ts` importing `@testing-library/jest-dom`
  - Update `frontend/vite.config.ts` to add the Vitest `test` block (`globals`, `environment: jsdom`, `setupFiles`)
  - Create `frontend/src/App.test.tsx` — smoke test asserting `App` renders without throwing
  - Run `npm test` from `frontend/` and confirm the smoke test passes
  - Run `npm run build` and confirm zero TypeScript errors
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.6, 4.4, 4.5_

- [ ] 7. Configure code quality tooling
  - Add `backend/pyproject.toml` with `[tool.isort]` profile set to `black`
  - Commit an `.eslintrc.cjs` (or `eslint.config.js`) with recommended rules + `eslint-config-prettier`
  - Commit a `.prettierrc` with project formatting preferences (2-space indent, single quotes, trailing commas)
  - Run `npm run lint` from `frontend/` and confirm zero errors on scaffold files
  - _Requirements: 5.1, 5.2, 5.3_

- [ ] 8. Write the README
  - Fill in `README.md` at the repository root with:
    - One-paragraph project summary
    - Local setup: backend steps (venv, pip install, .env, migrate, runserver)
    - Local setup: frontend steps (npm install, .env, npm run dev)
    - Running tests: `pytest` (backend), `npm test` (frontend)
    - Architecture overview paragraph referencing the tech stack (Django, DRF, React, Vite, ORS, Open-Meteo, Nominatim, Leaflet)
  - _Requirements: 3.3_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2", "5"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4"] },
    { "id": 4, "tasks": ["6"] },
    { "id": 5, "tasks": ["7", "8"] }
  ]
}
```

## Notes

- Tasks 2 and 5 (backend and frontend bootstrap) can run in parallel — they have no shared dependencies.
- Task 7 (code quality tooling) and Task 8 (README) can also run in parallel after Task 6.
- The `.env` files created in Tasks 3 and 5 are gitignored and must be created manually by each developer following `.env.example`.
- All third-party services used in this scaffold (ORS, Open-Meteo, Nominatim) are free and require no API keys. API keys may be added in later tasks if usage limits are reached.
- Keep `backend/.venv/` out of the repository; the correct install path is always `pip install -r requirements.txt` inside an activated virtual environment.

# Requirements Document

## Introduction

This document describes the requirements for the initial repository setup of the Weather-Aware Truck Routing application. The scope covers creating a functional monorepo containing a Django REST API backend and a Vite + React + TypeScript frontend, wired together with CORS, runnable locally, and verified by automated tests.

This is the foundation for all subsequent feature development. Every other task (routing, weather, risk scoring, map UI) depends on this scaffold being correct.

## Glossary

| Term | Definition |
|---|---|
| **System** | The Weather-Aware Truck Routing application, comprising backend and frontend together |
| **Backend** | The Django + Django REST Framework server running at `localhost:8000` |
| **Frontend** | The Vite + React + TypeScript app running at `localhost:5173` |
| **Health endpoint** | The `GET /api/health/` Django endpoint that confirms the backend is running |
| **Stub endpoint** | A Django endpoint that accepts requests and returns HTTP 501 until its feature is implemented |
| **CORS** | Cross-Origin Resource Sharing — the browser security mechanism requiring the backend to explicitly allow requests from the frontend origin |
| **Monorepo** | A single Git repository containing both `backend/` and `frontend/` directories |
| **`.env`** | A local environment variable file that is gitignored and holds secrets like `SECRET_KEY` |
| **`.env.example`** | A committed template showing which environment variables are required, with no real secret values |

## Requirements

### Requirement 1: Backend Scaffold

A developer needs a working Django project so that they can implement API endpoints without any initial setup friction.

**User Story:** As a developer, I want a Django project with DRF and CORS configured so that I can start building API endpoints immediately.

#### Acceptance Criteria

1.1 THE System SHALL provide a `GET /api/health/` endpoint that returns HTTP 200 with the JSON body `{"status": "ok"}`.

1.2 THE System SHALL include stub endpoints `POST /api/routes/` and `POST /api/heatmap/` that return HTTP 501 until implemented.

1.3 THE Backend SHALL read `SECRET_KEY`, `DEBUG`, and `CORS_ALLOWED_ORIGINS` from a `.env` file using `python-dotenv`.

1.4 IF the `SECRET_KEY` environment variable is not set, THEN THE Backend SHALL raise an `ImproperlyConfigured` error at startup.

1.5 THE Backend SHALL allow HTTP requests from `http://localhost:5173` via `django-cors-headers`.

1.6 THE Backend SHALL include `requirements.txt` listing all runtime dependencies and `requirements-dev.txt` listing development-only dependencies.

1.7 THE Backend SHALL include a `.env.example` file committed to the repository that documents all required environment variables without real values.

---

### Requirement 2: Frontend Scaffold

A developer needs a working React project so that they can build UI components without any initial setup friction.

**User Story:** As a developer, I want a Vite + React + TypeScript app with an Axios API client configured so that I can call backend endpoints immediately.

#### Acceptance Criteria

2.1 THE Frontend SHALL render a page at `http://localhost:5173` without runtime errors when the development server is running.

2.2 WHEN the Frontend loads in the browser, THE System SHALL make a `GET /api/health/` request and display "Backend connected ✓" if the response is HTTP 200.

2.3 IF the health check request fails or returns a non-200 status, THEN THE Frontend SHALL display an error banner without crashing.

2.4 THE Frontend SHALL include an Axios client instance configured with a base URL read from the `VITE_API_BASE_URL` environment variable, defaulting to `http://localhost:8000/api`.

2.5 THE Frontend SHALL include a `.env.example` file committed to the repository documenting the `VITE_API_BASE_URL` variable.

2.6 THE Frontend SHALL produce zero TypeScript type errors when `npm run build` is executed.

---

### Requirement 3: Repository Structure

A developer needs a clean, well-organised repository so that the project is easy to navigate and submit for review.

**User Story:** As a developer and reviewer, I want a monorepo with a standard layout, proper gitignores, and a README so that onboarding and review are frictionless.

#### Acceptance Criteria

3.1 THE System SHALL organise source code in a monorepo with `backend/` and `frontend/` as top-level directories.

3.2 THE System SHALL include a root `.gitignore` that excludes `backend/.venv/`, `backend/.env`, `frontend/node_modules/`, `frontend/.env`, `__pycache__/`, `*.pyc`, `dist/`, and `.DS_Store`.

3.3 THE System SHALL include a `README.md` at the repository root that documents local setup steps for both backend and frontend, how to run tests, and the architecture overview.

---

### Requirement 4: Automated Tests

A developer needs a passing test suite at baseline so that any regression introduced in future tasks is immediately detectable.

**User Story:** As a developer, I want automated tests for the health endpoint and the frontend scaffold so that I can detect regressions as I add features.

#### Acceptance Criteria

4.1 THE Backend SHALL include a pytest test that asserts `GET /api/health/` returns HTTP 200 with body `{"status": "ok"}`.

4.2 THE Backend SHALL include pytest tests that assert `POST /api/routes/` and `POST /api/heatmap/` each return HTTP 501.

4.3 WHEN `pytest` is run from the `backend/` directory, THE Backend SHALL report all tests as passing with zero failures.

4.4 THE Frontend SHALL include a Vitest smoke test that asserts the `App` component renders without throwing.

4.5 WHEN `npm test` is run from the `frontend/` directory, THE Frontend SHALL report all tests as passing with zero failures.

---

### Requirement 5: Code Quality Tooling

A developer needs formatting and linting tools configured so that code style is consistent from the first commit.

**User Story:** As a developer, I want black, isort, ESLint, and Prettier configured so that I can format code consistently without manual effort.

#### Acceptance Criteria

5.1 THE Backend SHALL include `black` and `isort` in `requirements-dev.txt` and a `pyproject.toml` or `setup.cfg` with `isort` configured to be compatible with `black`.

5.2 THE Frontend SHALL include `eslint` and `prettier` in `devDependencies` with a configuration file committed to the repository.

5.3 WHEN `npm run lint` is executed from the `frontend/` directory, THE Frontend SHALL report zero linting errors on the scaffold source files.

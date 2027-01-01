# Spotter Assessment — Development Standards

This file is active for every task in this workspace. Read it fully before writing any code.

The assessment scores: **40% logic correctness, 40% UI/map performance, 15% code quality, 5% docs**. Every decision must serve that weight distribution. Do not over-engineer docs. Do not under-engineer the risk scoring engine.

---

## Part 1 — The Non-Negotiables

### 1.1 Correctness First

The weather risk rules are a deterministic table. They are not guesses, not approximations. Every threshold boundary must be unit-tested with the exact value on the boundary. If `wind >= 55 mph` triggers No Travel, then a test must assert `54.9 → Severe` and `55.0 → No Travel`.

The route recommendation priority is an ordered sort key: `(severe_miles, high_miles, avg_risk_score, duration_sec)`. Ties at one level must fall through to the next. Test tie-breaking explicitly.

ETA calculation at each checkpoint determines which forecast hour to pull from Open-Meteo. Off-by-one errors here silently corrupt every downstream risk score. Test checkpoint interpolation against a known route geometry.

### 1.2 No Silent Failures

Every `except` block must either re-raise, log and re-raise, or return a typed error variant. No bare `except Exception: pass` or `except Exception: return {}`.

Every `catch` block in TypeScript must either re-throw, set an error state the UI renders, or report to the error tracker. No `.catch(() => {})`.

A missing forecast from Open-Meteo for a checkpoint is not an excuse to skip that checkpoint silently. Return a `risk_level: "unknown"` and surface it in the UI so the driver knows the data is incomplete.

### 1.3 No Hallucinated APIs

Before using any Python package or npm module, verify it exists in `requirements.txt` or `package.json` respectively. Do not invent method signatures. If unsure of an API, check the installed version's actual docs.

---

## Part 2 — Backend Standards (Django + DRF)

### 2.1 View Structure

Use DRF `APIView` or `@api_view` only. Never mix Django's plain `HttpResponse` with DRF responses — pick one and stay consistent. For this project: DRF throughout.

Class-based views for anything with more than two HTTP methods. Function-based `@api_view` only for simple single-method endpoints like the health check.

### 2.2 Serializers Are the Contract

Every request body must go through a DRF serializer with explicit field types and validators. Never access `request.data["key"]` directly in a view — that bypasses validation.

```python
# Wrong — AI slop pattern
def post(self, request):
    origin = request.data.get("origin", "")
    ...

# Right
class RouteRequestSerializer(serializers.Serializer):
    origin = serializers.CharField(max_length=500)
    destination = serializers.CharField(max_length=500)
    departure_datetime = serializers.DateTimeField()
    load_weight_lbs = serializers.FloatField(min_value=0, max_value=200_000)
```

### 2.3 Service Layer — No Business Logic in Views

Views dispatch; they do not compute. The routing orchestration, weather fetching, ETA math, and risk scoring all live in `api/services/`. A view should be readable in 15 lines.

Directory structure for `api/`:
```
api/
  services/
    routing.py        # ORS calls, geocoding, route parsing
    weather.py        # Open-Meteo calls, checkpoint weather fetch
    risk.py           # Risk classification, load overrides, route scoring
    checkpoint.py     # Geometry interpolation, ETA calculation
  serializers.py
  views.py
  urls.py
  tests/
    test_risk.py
    test_checkpoint.py
    test_health.py
```

### 2.4 Typed Return Values from Services

Service functions return dataclasses or typed dicts, not raw dicts. A raw dict means the call site has no IDE support and no runtime contract.

```python
# Wrong
def classify_risk(wind, rain, snow, load_lbs):
    return {"level": "High", "reason": "wind"}

# Right
from dataclasses import dataclass
from enum import Enum

class RiskLevel(str, Enum):
    LOW = "low"
    MODERATE = "moderate"
    HIGH = "high"
    SEVERE = "severe"
    NO_TRAVEL = "no_travel"
    UNKNOWN = "unknown"

@dataclass
class RiskResult:
    level: RiskLevel
    wind_mph: float
    rain_in_hr: float
    snow_in_hr: float
    load_override: bool
```

### 2.5 External API Calls

Always set a timeout. Always handle HTTP errors explicitly. Never let `requests.get(url)` run without `timeout=` — a hanging Open-Meteo call will block the entire Django worker.

```python
# Wrong
response = requests.get(url)
data = response.json()

# Right
try:
    response = requests.get(url, timeout=10)
    response.raise_for_status()
    return response.json()
except requests.Timeout:
    raise WeatherServiceError("Open-Meteo timed out after 10s")
except requests.HTTPError as e:
    raise WeatherServiceError(f"Open-Meteo returned {e.response.status_code}")
```

### 2.6 N+1 Queries and Batching

Open-Meteo supports bulk coordinates in a single request via its `/v1/forecast` endpoint. Do not make one HTTP call per checkpoint — that is an O(n) API fan-out that will hit rate limits and take 10+ seconds for a 50-checkpoint route. Batch all checkpoints across all three routes into the minimum number of requests.

### 2.7 Cache Weather Responses

Round checkpoint coordinates to 2 decimal places (~1km grid) and the forecast hour to the nearest hour before using as a cache key. Use Django's in-memory cache (`from django.core.cache import cache`). This prevents redundant API calls when two routes share geographic corridors.

```python
cache_key = f"weather:{lat:.2f}:{lon:.2f}:{dt.strftime('%Y%m%d%H')}"
```

### 2.8 Error Response Shape

All error responses must use a consistent shape so the frontend can handle them uniformly:

```json
{"error": {"code": "GEOCODING_FAILED", "message": "Could not geocode 'Narnia'"}}
```

Never return Django's default HTML error pages to an API client. Set `handler400`, `handler404`, `handler500` in `urls.py` to return JSON.

---

## Part 3 — Frontend Standards (React + TypeScript)

### 3.1 Server State Lives in TanStack Query

All backend calls go through `useQuery` or `useMutation` from `@tanstack/react-query`. Never use `useEffect` + `useState` for data fetching. This is the single most common AI slop pattern in React.

```tsx
// Wrong — AI slop pattern #1
const [routes, setRoutes] = useState(null)
useEffect(() => {
  fetch('/api/routes/').then(r => r.json()).then(setRoutes)
}, [])

// Right
const { data: routes, isLoading, error } = useMutation({
  mutationFn: (payload: RouteRequest) => apiClient.post('/routes/', payload),
})
```

### 3.2 Every Async UI State Must Be Rendered

Loading, error, empty, and data states are four different things. All four must render something intentional. A spinner that never goes away, an empty map with no explanation, and a silent network error are all bugs.

```tsx
// Wrong
if (!routes) return <div>Loading...</div>
return <Map routes={routes} />

// Right
if (isLoading) return <RoutesSkeleton />
if (error) return <ErrorBanner message={error.message} onRetry={refetch} />
if (!data?.routes.length) return <EmptyState message="No routes found for this origin/destination." />
return <Map routes={data.routes} />
```

### 3.3 Type Everything — No `any`

Every API response shape must have a TypeScript interface in `src/types/`. Props are typed. Event handlers are typed. No `as any`, no `// @ts-ignore` except as a documented last resort.

```ts
// src/types/route.ts
export interface Checkpoint {
  lat: number
  lon: number
  distance_miles: number
  eta_utc: string
  wind_mph: number
  rain_in_hr: number
  snow_in_hr: number
  risk_level: RiskLevel
}

export interface Route {
  id: string
  geometry: GeoJSON.LineString
  distance_miles: number
  duration_sec: number
  checkpoints: Checkpoint[]
  summary: RouteSummary
  recommended: boolean
}
```

### 3.4 Stable References for Memoised Components

If a component is wrapped in `React.memo`, the parent must provide stable references via `useCallback` for function props and `useMemo` for object props. A `memo` without stable parent references is worse than no `memo` — it runs the comparison and loses anyway.

### 3.5 Unhandled Async Rejection Is a Bug

Event handlers that fire async work must catch, show feedback, and not swallow the rejection.

```tsx
// Wrong
onClick={() => submitForm(data)}

// Right
onClick={() => {
  submitForm(data).catch((err) => {
    toast.error(err.message ?? 'Something went wrong')
  })
}}
```

### 3.6 No Duplicate Utilities

Before writing a new helper (date formatting, coordinate rounding, risk color lookup), check `src/lib/` first. Every shared utility lives there. Never duplicate a formatter across two feature folders.

---

## Part 4 — Map Standards (Leaflet + react-leaflet)

### 4.1 Leaflet Instance Isolation

Never access the Leaflet `L` global directly in React components. Use `useMap()` from `react-leaflet` inside a child of `<MapContainer>`. The map instance is not available on the first render.

### 4.2 Route Polylines Use Correct Weight and Color Semantics

Three routes on the same map need visual hierarchy, not just three random colors. Use:
- Recommended route: `weight: 5`, fully saturated color (e.g., `#2563EB` blue)
- Non-selected routes: `weight: 3`, muted (e.g., `#94A3B8` grey)
- Selected (non-recommended): `weight: 4`, distinct but secondary (e.g., `#0D9488` teal)

Do not use all three routes at the same visual weight. The recommended route must be immediately obvious without needing to read a legend.

### 4.3 Checkpoint Markers Use Risk Semantics, Not Random Colors

Risk level → marker color is a data mapping, not decoration:
- `low` → `#22C55E` (green)
- `moderate` → `#EAB308` (amber)
- `high` → `#F97316` (orange)
- `severe` → `#EF4444` (red)
- `no_travel` → `#7C3AED` (purple — distinct from danger red)
- `unknown` → `#6B7280` (grey)

These mappings must be a single exported constant in `src/lib/riskColors.ts`. Never inline color strings in component files.

### 4.4 Heatmap Layer Must Use Correct Intensity Mapping

The heatmap intensity is the numeric risk score (low=0.2, moderate=0.4, high=0.6, severe=0.8, no_travel=1.0). Do not use raw wind speed as intensity — that mixes units with risk semantics.

The heatmap layer must be a separate Leaflet layer that can be toggled independently of the route lines. When the slider moves, only the heatmap data updates — the route polylines do not re-render.

### 4.5 Do Not Re-Render Route Polylines on Slider Change

The forecast slider controls heatmap data only. Route geometry and risk markers are fixed after the initial API response. Ensure the component tree is structured so slider state does not flow as a prop into `<RoutePolyline>` or `<CheckpointMarker>`. Use component co-location and separate state slices.

### 4.6 Fit Bounds After Route Load

After routes are returned, call `map.fitBounds(allRouteBounds, { padding: [40, 40] })` so the full trip is visible without manual zooming. Do not hard-code a default zoom level.

### 4.7 Marker Popups Show Actionable Information

A marker popup must show: checkpoint location (lat/lon truncated to 4dp), ETA, weather values (wind mph, rain in/hr, snow in/hr), and risk level with color. Not just `Risk: High`. The driver needs to know *why* it's high.

---

## Part 5 — UI/UX Standards (Anti-Slop)

### 5.1 The Slop Audit — Run Before Every Component

Before writing any JSX, score the planned component against these four questions:

1. **Hierarchy** — does one element clearly lead the eye, or is everything equal weight?
2. **Specificity** — does the copy contain a real number, unit, or named entity? ("Wind: 47 mph" not "High winds expected")
3. **Restraint** — is each visual effect doing one job? No gradient + glassmorphism + shadow + animation on the same element.
4. **Opinion** — would this component look identical in a generic SaaS product?

If question 4 is "yes", redesign before writing.

### 5.2 Banned Visual Patterns

These are the statistical average of AI-generated UI. Any of these appearing in a PR is a slop finding:

- Purple/indigo gradients as primary backgrounds (acceptable as accent only)
- `Inter` or `Geist` as the only font with no typographic scale
- Three-column feature cards with parallel headlines and emoji icons
- Glassmorphism (`backdrop-filter: blur`) applied to more than one element per screen
- `rounded-2xl` or `rounded-3xl` on every card — use consistent, purposeful radius
- Soft `box-shadow` on every container — use shadow only to indicate elevation changes
- Emoji used as icons — use a real icon library (`lucide-react`) or SVG
- Animated gradient borders for no semantic reason
- Pulsing green status dots unless they indicate a genuinely live-updating value
- Copy containing: "Seamlessly", "Robust", "Leverage", "Unlock", "Transform your workflow", "At scale"

### 5.3 The App Has a Domain — Design for It

This is a trucking dispatch tool. The aesthetic should communicate utility, reliability, and urgency, not a SaaS marketing page.

Design direction: **functional-industrial** — dense information display, high-contrast risk indicators, monospaced ETAs and coordinates, weather data tables not cards, clear route comparison without decoration.

Reference: weather radar interfaces, air traffic control dashboards, logistics dispatch software. Not a travel booking app. Not a startup landing page.

### 5.4 Typography

Establish a scale and use nothing outside it. Three weights maximum (regular/medium/semibold). One font family for UI text, one monospace family for coordinates and ETAs (coordinates are data, not prose).

```css
/* Example — not prescriptive, but this type of intentionality */
--font-ui: 'DM Sans', system-ui, sans-serif;
--font-data: 'JetBrains Mono', 'Fira Code', monospace;

--text-xs: 0.75rem;
--text-sm: 0.875rem;
--text-base: 1rem;
--text-lg: 1.125rem;
--text-xl: 1.25rem;
--text-2xl: 1.5rem;
```

### 5.5 Color Semantics

The risk color system (green → amber → orange → red → purple) is load-bearing. Every other use of color in the UI must not compete with it. Background colors should be neutral (slate/zinc scale). Accent can be a single blue for interactive elements.

Never use red for anything other than high-risk/no-travel indicators and destructive actions. Never use green for anything other than low-risk indicators and success states.

### 5.6 Layout — The Map Is Primary

The map takes 60–70% of the viewport. The route summary panel is secondary and collapsible on smaller screens. The input form is a top bar or left sidebar, not a centered hero.

Do not create a centered hero → feature cards → CTA layout. This is a tool, not a marketing page.

### 5.7 Loading States Are Not Spinners

A spinner tells the user nothing. For route computation (which involves geocoding + routing + weather fetch + risk scoring), show a progress indicator with stage labels:

```
Geocoding origin...      ✓
Fetching routes...       ✓
Sampling checkpoints...  →
Fetching weather...      –
Scoring risk...          –
```

This communicates what the system is doing and sets realistic expectations for a 3–8 second computation.

### 5.8 Empty States Have Instructions

If no routes are found, explain why and what to try. "No routes found" alone is not an empty state — it's a dead end.

---

## Part 6 — Code Quality Standards

### 6.1 Name Things for What They Are

- `classify_wind_risk(wind_mph, load_lbs)` not `process_data(data, weight)`
- `SEVERE_WIND_THRESHOLD_MPH = 45` not `THRESHOLD_3 = 45`
- `CheckpointRiskBadge` not `Badge`
- `useRouteComputation` not `useData`

### 6.2 Comments Explain Why, Not What

```python
# Wrong — restates the code
# Check if wind speed is greater than 55
if wind_mph >= 55:

# Right — explains the domain rule
# ≥55 mph wind triggers No Travel regardless of load (see assessment PDF, Risk Rules table)
if wind_mph >= 55:
```

### 6.3 One Concept Per Module

`risk.py` contains risk classification logic only. It does not make HTTP calls. It does not know about Django requests. It takes numbers and returns `RiskResult` objects.

`weather.py` fetches weather data only. It does not apply risk rules. It returns raw weather readings.

`checkpoint.py` does geometry interpolation and ETA math only.

If a module's first line of its docstring contains "and", split it.

### 6.4 Tests Test Behavior, Not Implementation

```python
# Wrong — tests the implementation
def test_risk_classifier_calls_load_override():
    with patch.object(RiskClassifier, '_apply_load_override') as mock:
        classify_risk(46, 0, 0, 35_000)
        mock.assert_called_once()

# Right — tests the behavior
def test_wind_45_to_54_with_load_over_30k_is_no_travel():
    result = classify_risk(wind_mph=50, rain=0, snow=0, load_lbs=31_000)
    assert result.level == RiskLevel.NO_TRAVEL
    assert result.load_override is True
```

### 6.5 Avoid Speculative Abstraction

Do not create an `AbstractRouteProvider` interface with one implementation. Do not create a `RouteServiceFactory`. Do not create a `BaseSerializer` that three serializers extend unless they genuinely share fields. Write the simplest thing that works, then extract if a real second use case appears.

### 6.6 Commit Messages Are Statements of Change

```
# Wrong
fix stuff
update routes
WIP

# Right
feat(risk): apply load-weight overrides to wind thresholds
fix(checkpoint): off-by-one in ETA interpolation at route end
perf(heatmap): batch Open-Meteo calls across all routes in single request
```

Format: `type(scope): description` — types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`.

---

## Part 7 — The Pre-Commit Checklist

Run this mentally before every commit:

**Logic:**
- [ ] Risk thresholds match the PDF table exactly (spot-check: wind 54 mph → Severe, 55 mph → No Travel)
- [ ] Load override rules: 45–54 mph + >30k lb → No Travel; 35–44 mph + >40k lb → Severe
- [ ] Route ranking: severe_miles → high_miles → avg_risk → duration (all four levels)
- [ ] ETAs at checkpoints use departure_datetime + travel time, not current time

**Backend:**
- [ ] No bare `except Exception` blocks
- [ ] All external HTTP calls have `timeout=` set
- [ ] No `request.data["key"]` access outside serializer validation
- [ ] Open-Meteo calls are batched, not per-checkpoint

**Frontend:**
- [ ] No `useEffect` + `useState` for data fetching
- [ ] All four states rendered: loading, error, empty, data
- [ ] No `any` types in modified files
- [ ] No unhandled async rejections in event handlers

**Map:**
- [ ] Slider change does not re-render route polylines
- [ ] Risk colors match the canonical map in `src/lib/riskColors.ts`
- [ ] `fitBounds` called after route load

**UI:**
- [ ] No banned visual patterns (purple gradient background, emoji icons, parallel three-card grid)
- [ ] Risk colors are not used for non-risk UI elements
- [ ] Copy contains specific values, not benefit-speak
- [ ] Loading state shows stage labels, not a bare spinner

---

## Part 8 — What This App Is Not

Do not build:

- An authentication system (no login, no user accounts)
- A database for saving trips (no models beyond what's needed for caching)
- A mobile-first layout (desktop-primary is fine; mobile-usable is the bar)
- Multiple API versions (`/api/v1/` etc.) — there's one version
- A plugin architecture, provider hierarchy, or any abstraction not demanded by an existing second use case
- A "dashboard" with KPI cards showing app metrics
- Any UI element that exists to look impressive rather than inform the driver

If it's not in the assessment PDF, it needs to justify its existence before being built.

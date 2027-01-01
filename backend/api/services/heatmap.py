"""Corridor 0–48 hour weather heatmap grid builder."""

from datetime import datetime, timedelta, timezone

from .checkpoint import Coordinate
from .risk import classify_risk
from .weather import fetch_batched_weather


def build_heatmap_slices(
    all_route_coords: list[Coordinate],
    departure_dt: datetime,
    load_weight_lbs: float,
    truck_length_ft: float = 53.0,
    rows: int = 5,
    cols: int = 7,
    hours: int = 48,
) -> list[dict]:
    """Build batched 0–48 hour corridor heatmap slices using numeric risk scoring."""
    if not all_route_coords:
        return []

    min_lat = min(c.lat for c in all_route_coords) - 0.8
    max_lat = max(c.lat for c in all_route_coords) + 0.8
    min_lng = min(c.lng for c in all_route_coords) - 1.0
    max_lng = max(c.lng for c in all_route_coords) + 1.0

    grid_coords: list[tuple[float, float]] = []
    for r in range(rows):
        lat = min_lat + (max_lat - min_lat) * (r / max(1, rows - 1))
        for c in range(cols):
            lng = min_lng + (max_lng - min_lng) * (c / max(1, cols - 1))
            grid_coords.append((round(lat, 2), round(lng, 2)))

    # Fetch 1 forecast per grid coordinate per 3-hour step, interpolated across 0–48h.
    step_hours = list(range(0, hours + 1, 3))
    queries: list[tuple[float, float, datetime]] = []
    dep_utc = departure_dt.astimezone(timezone.utc)
    for lat, lng in grid_coords:
        for h in step_hours:
            queries.append((lat, lng, dep_utc + timedelta(hours=h)))

    readings = fetch_batched_weather(queries)

    # Index readings by (coord_idx, hour_bucket)
    grid_by_hour: dict[int, list[dict]] = {h: [] for h in step_hours}
    ptr = 0
    for lat, lng in grid_coords:
        for h in step_hours:
            reading = readings[ptr]
            ptr += 1
            risk = classify_risk(reading, load_weight_lbs, truck_length_ft)
            # Keep every valid grid cell so calm corridors still show a faint low-risk heatmap
            if risk.level.value != "unknown":
                grid_by_hour[h].append(
                    {
                        "lat": lat,
                        "lng": lng,
                        "windMph": reading.wind_mph or 0.0,
                        "rainInHr": reading.rain_in_hr or 0.0,
                        "snowInHr": reading.snow_in_hr or 0.0,
                        "riskLevel": risk.level.value,
                        "score": risk.score,
                        "dominantFactor": risk.dominant_factor,
                    }
                )

    slices: list[dict] = []
    for h in range(hours + 1):
        nearest_bucket = min(step_hours, key=lambda b: abs(b - h))
        ts = (dep_utc + timedelta(hours=h)).isoformat()
        slices.append(
            {
                "hourOffset": h,
                "timestampIso": ts,
                "points": grid_by_hour[nearest_bucket],
            }
        )
    return slices

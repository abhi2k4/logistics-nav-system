"""Geocoding via Nominatim plus 3-route generation via OSRM."""

from dataclasses import dataclass

import requests

from .checkpoint import Coordinate, haversine_miles
from .errors import GeocodingError, RoutingServiceError

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
OSRM_ROUTE_URL = "https://router.project-osrm.org/route/v1/driving"
USER_AGENT = "SpotterWeatherTruckRouting/1.0 (assessment)"
METERS_PER_MILE = 1609.344
MAX_GEOMETRY_POINTS = 140


@dataclass(frozen=True)
class GeocodedPlace:
    query: str
    label: str
    lat: float
    lng: float


@dataclass(frozen=True)
class RawRoute:
    id: str
    name: str
    corridor_code: str
    via_summary: str
    distance_miles: float
    duration_sec: float
    geometry: list[Coordinate]


def geocode_place(query: str) -> GeocodedPlace:
    """Resolve a free-text city or address via OpenStreetMap Nominatim."""
    try:
        resp = requests.get(
            NOMINATIM_URL,
            params={"q": query, "format": "json", "limit": 1, "addressdetails": 1},
            headers={"User-Agent": USER_AGENT},
            timeout=10,
        )
        resp.raise_for_status()
        results = resp.json()
    except requests.Timeout as exc:
        raise GeocodingError("Nominatim geocoding timed out after 10s.") from exc
    except requests.RequestException as exc:
        raise GeocodingError(f"Geocoding request failed: {exc}") from exc

    if not results:
        raise GeocodingError(f"Could not find location '{query}'.")

    top = results[0]
    addr = top.get("address") or {}
    city = (
        addr.get("city")
        or addr.get("town")
        or addr.get("village")
        or addr.get("municipality")
        or str(top.get("display_name", query)).split(",")[0].strip()
    )
    state = addr.get("state_code") or addr.get("state") or ""
    short_label = f"{city}, {state}".strip(", ") if state else city

    return GeocodedPlace(
        query=query,
        label=short_label,
        lat=float(top["lat"]),
        lng=float(top["lon"]),
    )


def _downsample(
    coords: list[Coordinate], max_points: int = MAX_GEOMETRY_POINTS
) -> list[Coordinate]:
    if len(coords) <= max_points:
        return coords
    step = (len(coords) - 1) / (max_points - 1)
    sampled = [coords[round(i * step)] for i in range(max_points - 1)]
    sampled.append(coords[-1])
    return sampled


def _call_osrm(waypoints: list[Coordinate], alternatives: bool = False) -> list[dict]:
    coord_str = ";".join(f"{c.lng:.5f},{c.lat:.5f}" for c in waypoints)
    params = {
        "overview": "full",
        "geometries": "geojson",
        "alternatives": "true" if alternatives else "false",
    }
    try:
        resp = requests.get(f"{OSRM_ROUTE_URL}/{coord_str}", params=params, timeout=12)
        resp.raise_for_status()
        payload = resp.json()
    except requests.Timeout as exc:
        raise RoutingServiceError("OSRM routing timed out after 12s.") from exc
    except requests.RequestException as exc:
        raise RoutingServiceError(f"Routing service request failed: {exc}") from exc

    if payload.get("code") != "Ok" or not payload.get("routes"):
        raise RoutingServiceError("Routing service returned no drivable routes.")
    return payload["routes"]


def _parse_osrm_route(
    route_data: dict,
    route_id: str,
    name: str,
    corridor_code: str,
    via_summary: str,
) -> RawRoute:
    coords_raw = route_data["geometry"]["coordinates"]
    geometry = _downsample(
        [Coordinate(lat=float(lat), lng=float(lng)) for lng, lat in coords_raw]
    )
    distance_miles = round(float(route_data["distance"]) / METERS_PER_MILE, 1)
    duration_sec = float(route_data["duration"])
    return RawRoute(
        id=route_id,
        name=name,
        corridor_code=corridor_code,
        via_summary=via_summary,
        distance_miles=distance_miles,
        duration_sec=duration_sec,
        geometry=geometry,
    )


def fetch_three_routes(
    origin: GeocodedPlace, destination: GeocodedPlace
) -> list[RawRoute]:
    """Fetch 3 distinct drivable highway route options using OSRM."""
    start = Coordinate(origin.lat, origin.lng)
    end = Coordinate(destination.lat, destination.lng)

    osrm_routes = _call_osrm([start, end], alternatives=True)
    parsed: list[RawRoute] = []
    labels = [
        (
            "primary",
            "Primary Corridor",
            "ALT-1",
            f"Direct route {origin.label} → {destination.label}",
        ),
        ("alt-1", "Alternate Corridor", "ALT-2", "Secondary highway alternative"),
        (
            "alt-2",
            "Bypass Corridor",
            "ALT-3",
            "Detour corridor bypassing primary weather",
        ),
    ]

    for idx, data in enumerate(osrm_routes[:3]):
        rid, name, code, via = labels[idx]
        parsed.append(_parse_osrm_route(data, rid, name, code, via))

    # OSRM sometimes returns only 1–2 alternatives; synthesize offset via-waypoint detours so the
    # driver always receives 3 real drivable road alternatives.
    # Try gentler offsets first so we stay on highway corridors instead of forcing 25 mph backroads.
    if len(parsed) < 3:
        primary_miles = parsed[0].distance_miles
        primary_sec = parsed[0].duration_sec
        mid_lat = (origin.lat + destination.lat) / 2.0
        mid_lng = (origin.lng + destination.lng) / 2.0
        d_lat = destination.lat - origin.lat
        d_lng = destination.lng - origin.lng
        straight_miles = max(60.0, haversine_miles(start, end))
        norm = max(0.01, (d_lat**2 + d_lng**2) ** 0.5)
        unit_perp_lat = -d_lng / norm
        unit_perp_lng = d_lat / norm

        for rid, name, code, sign in (
            ("north-bypass", "Northern Bypass", "ALT-N", 1.0),
            ("south-bypass", "Southern Bypass", "ALT-S", -1.0),
        ):
            if len(parsed) >= 3:
                break
            best_candidate: RawRoute | None = None
            for factor in (0.10, 0.16, 0.22):
                offset = min(0.22, max(0.07, straight_miles / 3000.0)) * (factor / 0.16)
                via_pt = Coordinate(
                    mid_lat + sign * unit_perp_lat * norm * offset,
                    mid_lng + sign * unit_perp_lng * norm * offset,
                )
                detour_data = _call_osrm([start, via_pt, end], alternatives=False)[0]
                candidate = _parse_osrm_route(
                    detour_data, rid, name, code, f"Via {code} bypass corridor"
                )
                is_duplicate = any(
                    abs(candidate.distance_miles - r.distance_miles) < 2.0
                    for r in parsed
                )
                avg_mph = candidate.distance_miles / max(
                    0.1, candidate.duration_sec / 3600.0
                )
                is_sane_highway = (
                    avg_mph >= 38.0
                    and candidate.distance_miles <= primary_miles * 1.55
                    and candidate.duration_sec <= primary_sec * 1.85
                )
                if not is_duplicate and is_sane_highway:
                    best_candidate = candidate
                    break
                if not is_duplicate and best_candidate is None:
                    best_candidate = candidate
            if best_candidate is not None:
                parsed.append(best_candidate)

    return parsed[:3]

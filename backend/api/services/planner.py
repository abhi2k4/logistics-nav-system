"""Orchestrates routing, ETA sampling, weather fetching, risk scoring, and ranking."""

from datetime import datetime, timezone

from .checkpoint import sample_checkpoints
from .heatmap import build_heatmap_slices
from .risk import classify_risk, route_sort_key, summarize_route_risk
from .routing import fetch_three_routes, geocode_place
from .weather import fetch_batched_weather


def _format_duration(minutes: float) -> str:
    hrs = int(minutes // 60)
    mins = int(round(minutes % 60))
    if hrs == 0:
        return f"{mins}m"
    if mins == 0:
        return f"{hrs}h"
    return f"{hrs}h {mins}m"


def plan_weather_routes(
    origin_query: str,
    destination_query: str,
    departure_dt: datetime,
    load_weight_lbs: float,
    sample_interval_miles: int,
    truck_length_ft: float = 53.0,
    include_heatmap: bool = True,
) -> dict:
    """Compute 3 ranked weather-aware truck routes and 0–48h corridor heatmap."""
    origin = geocode_place(origin_query)
    destination = geocode_place(destination_query)
    raw_routes = fetch_three_routes(origin, destination)

    # Sample ETA-synced checkpoints for all 3 routes first
    route_checkpoints = [
        sample_checkpoints(
            geometry=route.geometry,
            total_distance_miles=route.distance_miles,
            total_duration_sec=route.duration_sec,
            departure_dt=departure_dt,
            interval_miles=sample_interval_miles,
        )
        for route in raw_routes
    ]

    # Single batched Open-Meteo fetch across ALL checkpoints of ALL 3 routes (no N+1)
    flat_queries = [(cp.lat, cp.lng, cp.eta) for cps in route_checkpoints for cp in cps]
    flat_readings = fetch_batched_weather(flat_queries)

    scored_routes: list[tuple[tuple[float, float, float, float, float], dict]] = []
    cursor = 0

    for route, cps in zip(raw_routes, route_checkpoints):
        cp_payloads: list[dict] = []
        scored_segments = []

        for cp in cps:
            reading = flat_readings[cursor]
            cursor += 1
            risk = classify_risk(reading, load_weight_lbs, truck_length_ft)
            scored_segments.append((cp.segment_miles, reading, risk))

            cp_payloads.append(
                {
                    "index": cp.index,
                    "mileMarker": cp.mile_marker,
                    "lat": cp.lat,
                    "lng": cp.lng,
                    "etaIso": cp.eta.isoformat(),
                    "etaOffsetHours": cp.eta_offset_hours,
                    "segmentMiles": cp.segment_miles,
                    "locationLabel": (
                        origin.label
                        if cp.index == 0
                        else (
                            destination.label
                            if cp.index == len(cps) - 1
                            else f"{route.corridor_code} · MI {int(cp.mile_marker)}"
                        )
                    ),
                    "weather": {
                        "windMph": (
                            reading.wind_mph if reading.wind_mph is not None else 0.0
                        ),
                        "rainInHr": (
                            reading.rain_in_hr
                            if reading.rain_in_hr is not None
                            else 0.0
                        ),
                        "snowInHr": (
                            reading.snow_in_hr
                            if reading.snow_in_hr is not None
                            else 0.0
                        ),
                        "temperatureF": (
                            round(reading.temperature_f)
                            if reading.temperature_f is not None
                            else 0
                        ),
                    },
                    "risk": {
                        "level": risk.level.value,
                        "baseLevel": risk.base_level.value,
                        "score": risk.score,
                        "windLevel": risk.wind_level.value,
                        "rainLevel": risk.rain_level.value,
                        "snowLevel": risk.snow_level.value,
                        "dominantFactor": risk.dominant_factor,
                        "loadEscalated": risk.load_override,
                        "escalationReason": risk.escalation_reason,
                        "highProfileAdvisory": risk.high_profile_advisory,
                    },
                }
            )

        summary = summarize_route_risk(scored_segments)
        duration_min = round(route.duration_sec / 60.0)
        sort_key = route_sort_key(summary, route.duration_sec)

        scored_routes.append(
            (
                sort_key,
                {
                    "id": route.id,
                    "name": route.name,
                    "corridorCode": route.corridor_code,
                    "viaSummary": route.via_summary,
                    "distanceMiles": route.distance_miles,
                    "durationMinutes": duration_min,
                    "geometry": [{"lat": p.lat, "lng": p.lng} for p in route.geometry],
                    "checkpoints": cp_payloads,
                    "breakdown": {
                        "lowMiles": round(summary.low_miles),
                        "moderateMiles": round(summary.moderate_miles),
                        "highMiles": round(summary.high_miles),
                        "severeMiles": round(summary.severe_miles),
                        "noTravelMiles": round(summary.no_travel_miles),
                        "unknownMiles": round(summary.unknown_miles),
                        "averageRiskScore": summary.average_risk_score,
                        "maxRiskLevel": summary.max_risk_level.value,
                        "peakWindMph": round(summary.peak_wind_mph),
                        "peakRainInHr": summary.peak_rain_in_hr,
                        "peakSnowInHr": summary.peak_snow_in_hr,
                        "dominantWeather": summary.dominant_weather,
                        "highProfileAdvisoryCount": summary.high_profile_advisory_count,
                    },
                    "isRecommended": False,
                    "rank": 0,
                    "recommendationReason": "",
                },
            )
        )

    scored_routes.sort(key=lambda pair: pair[0])
    ranked_routes = [pair[1] for pair in scored_routes]
    best = ranked_routes[0]

    for idx, r in enumerate(ranked_routes):
        r["rank"] = idx + 1
        r["isRecommended"] = idx == 0
        if idx == 0:
            if len(ranked_routes) > 1:
                nxt = ranked_routes[1]
                nt_diff = (
                    nxt["breakdown"]["noTravelMiles"] - r["breakdown"]["noTravelMiles"]
                )
                sev_diff = (
                    nxt["breakdown"]["severeMiles"] - r["breakdown"]["severeMiles"]
                )
                hi_diff = nxt["breakdown"]["highMiles"] - r["breakdown"]["highMiles"]
                if nt_diff > 0:
                    r["recommendationReason"] = (
                        f"Avoids {nt_diff} No Travel mi vs {nxt['corridorCode']}."
                    )
                elif sev_diff > 0:
                    r["recommendationReason"] = (
                        f"{sev_diff} fewer Severe mi than {nxt['corridorCode']}."
                    )
                elif hi_diff > 0:
                    r["recommendationReason"] = (
                        f"{hi_diff} fewer High-risk mi than {nxt['corridorCode']}."
                    )
                else:
                    r["recommendationReason"] = (
                        f"Lowest risk & fastest ETA ({_format_duration(r['durationMinutes'])})."
                    )
            else:
                r["recommendationReason"] = "Only drivable route returned."
        else:
            nt_extra = (
                r["breakdown"]["noTravelMiles"] - best["breakdown"]["noTravelMiles"]
            )
            sev_extra = r["breakdown"]["severeMiles"] - best["breakdown"]["severeMiles"]
            hi_extra = r["breakdown"]["highMiles"] - best["breakdown"]["highMiles"]
            min_diff = r["durationMinutes"] - best["durationMinutes"]
            if nt_extra > 0:
                r["recommendationReason"] = (
                    f"+{nt_extra} mi No Travel exposure vs recommended"
                )
            elif sev_extra > 0:
                r["recommendationReason"] = (
                    f"+{sev_extra} mi Severe exposure vs recommended"
                )
            elif hi_extra > 0:
                r["recommendationReason"] = (
                    f"+{hi_extra} mi High-risk exposure vs recommended"
                )
            elif min_diff > 0:
                r["recommendationReason"] = (
                    f"{_format_duration(min_diff)} slower at comparable risk"
                )
            else:
                r["recommendationReason"] = "Higher average risk score"

    heatmap_slices = []
    if include_heatmap:
        all_coords = [c for route in raw_routes for c in route.geometry]
        heatmap_slices = build_heatmap_slices(
            all_route_coords=all_coords,
            departure_dt=departure_dt,
            load_weight_lbs=load_weight_lbs,
            truck_length_ft=truck_length_ft,
        )

    return {
        "origin": {
            "id": origin.query.lower().replace(" ", "-")[:24],
            "city": origin.label.split(",")[0].strip(),
            "state": origin.label.split(",")[1].strip() if "," in origin.label else "",
            "label": origin.label,
            "lat": origin.lat,
            "lng": origin.lng,
        },
        "destination": {
            "id": destination.query.lower().replace(" ", "-")[:24],
            "city": destination.label.split(",")[0].strip(),
            "state": (
                destination.label.split(",")[1].strip()
                if "," in destination.label
                else ""
            ),
            "label": destination.label,
            "lat": destination.lat,
            "lng": destination.lng,
        },
        "departureIso": departure_dt.isoformat(),
        "loadWeightLb": int(load_weight_lbs),
        "truckLengthFt": int(truck_length_ft),
        "sampleIntervalMiles": sample_interval_miles,
        "routes": ranked_routes,
        "recommendedRouteId": best["id"],
        "heatmapSlices": heatmap_slices,
        "fetchedAtIso": datetime.now(timezone.utc).isoformat(),
        "dataSource": "live",
    }

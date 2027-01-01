"""Batched, grid-cached weather fetching from Open-Meteo."""

import logging
from datetime import datetime, timezone

import requests
from django.core.cache import cache

from .errors import WeatherServiceError
from .risk import WeatherReading

logger = logging.getLogger(__name__)

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
BATCH_SIZE = 45
CACHE_TTL_SECONDS = 3600
MM_TO_INCHES = 0.0393701
CM_TO_INCHES = 0.393701


def _hour_key(dt: datetime) -> str:
    utc_dt = dt.astimezone(timezone.utc)
    return utc_dt.strftime("%Y%m%d%H")


def _grid_cache_key(lat: float, lng: float, dt: datetime) -> str:
    # ~1km rounded grid key prevents redundant fetches for overlapping corridors (.kiro §2.7)
    return f"weather:{lat:.2f}:{lng:.2f}:{_hour_key(dt)}"


def _extract_hourly_reading(payload: dict, target_dt: datetime) -> WeatherReading:
    hourly = payload.get("hourly") or {}
    times: list[str] = hourly.get("time") or []
    target_prefix = target_dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H")

    match_idx: int | None = None
    for i, t_str in enumerate(times):
        if t_str.startswith(target_prefix):
            match_idx = i
            break

    if match_idx is None:
        return WeatherReading(
            wind_mph=None, rain_in_hr=None, snow_in_hr=None, temperature_f=None
        )

    def _val(key: str) -> float | None:
        arr = hourly.get(key)
        if not isinstance(arr, list) or match_idx >= len(arr) or arr[match_idx] is None:
            return None
        return float(arr[match_idx])

    wind_mph = _val("wind_speed_10m")
    rain_mm = _val("rain")
    snow_cm = _val("snowfall")
    temp_f = _val("temperature_2m")

    return WeatherReading(
        wind_mph=round(wind_mph, 1) if wind_mph is not None else None,
        rain_in_hr=round(rain_mm * MM_TO_INCHES, 2) if rain_mm is not None else None,
        snow_in_hr=round(snow_cm * CM_TO_INCHES, 2) if snow_cm is not None else None,
        temperature_f=round(temp_f, 1) if temp_f is not None else None,
    )


def fetch_batched_weather(
    queries: list[tuple[float, float, datetime]],
) -> list[WeatherReading]:
    """Fetch ETA-matched weather readings using batched Open-Meteo requests + cache."""
    if not queries:
        return []

    results: list[WeatherReading | None] = [None] * len(queries)
    missing_indices: list[int] = []

    for idx, (lat, lng, dt) in enumerate(queries):
        cached = cache.get(_grid_cache_key(lat, lng, dt))
        if isinstance(cached, WeatherReading):
            results[idx] = cached
        else:
            missing_indices.append(idx)

    # Deduplicate rounded coordinates across batches to minimize HTTP calls (.kiro §2.6)
    unique_coords: dict[tuple[float, float], list[int]] = {}
    for idx in missing_indices:
        lat, lng, _ = queries[idx]
        coord_key = (round(lat, 2), round(lng, 2))
        unique_coords.setdefault(coord_key, []).append(idx)

    coord_items = list(unique_coords.items())
    for start in range(0, len(coord_items), BATCH_SIZE):
        batch = coord_items[start : start + BATCH_SIZE]
        lats = ",".join(f"{c[0]:.2f}" for c, _ in batch)
        lngs = ",".join(f"{c[1]:.2f}" for c, _ in batch)

        try:
            resp = requests.get(
                OPEN_METEO_URL,
                params={
                    "latitude": lats,
                    "longitude": lngs,
                    "hourly": "wind_speed_10m,rain,snowfall,temperature_2m",
                    "wind_speed_unit": "mph",
                    "temperature_unit": "fahrenheit",
                    "forecast_days": 3,
                    "timezone": "UTC",
                },
                timeout=12,
            )
            resp.raise_for_status()
            payload = resp.json()
        except requests.Timeout as exc:
            raise WeatherServiceError("Open-Meteo timed out after 12s.") from exc
        except requests.RequestException as exc:
            logger.error("Open-Meteo request failed: %s", exc)
            raise WeatherServiceError(f"Open-Meteo request failed: {exc}") from exc

        payload_list = payload if isinstance(payload, list) else [payload]

        for (_, indices), item_payload in zip(batch, payload_list):
            for idx in indices:
                lat, lng, dt = queries[idx]
                reading = _extract_hourly_reading(item_payload, dt)
                results[idx] = reading
                cache.set(_grid_cache_key(lat, lng, dt), reading, CACHE_TTL_SECONDS)

    return [
        (
            r
            if r is not None
            else WeatherReading(wind_mph=None, rain_in_hr=None, snow_in_hr=None)
        )
        for r in results
    ]

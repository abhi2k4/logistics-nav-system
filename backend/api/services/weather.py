"""Batched, grid-cached weather fetching from Open-Meteo."""

import logging
import time
from datetime import datetime, timezone

import requests
from django.core.cache import cache

from .errors import WeatherServiceError
from .risk import WeatherReading

logger = logging.getLogger(__name__)

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
BATCH_SIZE = 25
CACHE_TTL_SECONDS = 3600
MM_TO_INCHES = 0.0393701
CM_TO_INCHES = 0.393701


def _hour_key(dt: datetime) -> str:
    utc_dt = dt.astimezone(timezone.utc)
    return utc_dt.strftime("%Y%m%d%H")


def _series_cache_key(lat: float, lng: float) -> str:
    # Cache the full multi-day hourly payload per ~1km rounded grid point so
    # repeated hours & overlapping routes never re-hit Open-Meteo.
    return f"weather_series:{lat:.2f}:{lng:.2f}"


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


def _fetch_open_meteo_batch(lats: str, lngs: str) -> list[dict]:
    """Fetch a batch from Open-Meteo with a single short retry on HTTP 429."""
    params = {
        "latitude": lats,
        "longitude": lngs,
        "hourly": "wind_speed_10m,rain,snowfall,temperature_2m",
        "wind_speed_unit": "mph",
        "temperature_unit": "fahrenheit",
        "forecast_days": 3,
        "timezone": "UTC",
    }
    last_exc: Exception | None = None
    for attempt in range(2):
        try:
            resp = requests.get(OPEN_METEO_URL, params=params, timeout=12)
            if resp.status_code == 429 and attempt == 0:
                logger.warning("Open-Meteo returned 429; retrying batch after 1.5s.")
                time.sleep(1.5)
                continue
            resp.raise_for_status()
            payload = resp.json()
            return payload if isinstance(payload, list) else [payload]
        except requests.Timeout as exc:
            raise WeatherServiceError("Open-Meteo timed out after 12s.") from exc
        except requests.HTTPError as exc:
            if exc.response is not None and exc.response.status_code == 429:
                # Surface rate-limit loudly in logs and let caller mark UNKNOWN rather than 502-crashing
                logger.error("Open-Meteo rate limit (429) on shared outbound IP.")
                raise WeatherServiceError(
                    "Open-Meteo rate limit (429) reached.",
                    code="WEATHER_RATE_LIMITED",
                    status_code=429,
                ) from exc
            last_exc = exc
            break
        except requests.RequestException as exc:
            last_exc = exc
            break

    logger.error("Open-Meteo request failed: %s", last_exc)
    raise WeatherServiceError(f"Open-Meteo request failed: {last_exc}") from last_exc


def fetch_batched_weather(
    queries: list[tuple[float, float, datetime]],
) -> list[WeatherReading]:
    """Fetch ETA-matched weather readings using batched Open-Meteo requests + series cache."""
    if not queries:
        return []

    results: list[WeatherReading | None] = [None] * len(queries)
    missing_indices: list[int] = []

    for idx, (lat, lng, dt) in enumerate(queries):
        cached = cache.get(_grid_cache_key(lat, lng, dt))
        if isinstance(cached, WeatherReading):
            results[idx] = cached
            continue
        series = cache.get(_series_cache_key(lat, lng))
        if isinstance(series, dict):
            reading = _extract_hourly_reading(series, dt)
            results[idx] = reading
            cache.set(_grid_cache_key(lat, lng, dt), reading, CACHE_TTL_SECONDS)
            continue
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
            payload_list = _fetch_open_meteo_batch(lats, lngs)
        except WeatherServiceError as exc:
            if exc.code == "WEATHER_RATE_LIMITED":
                # Keep routes alive with explicit UNKNOWN checkpoints instead of dropping the whole response
                for _, indices in batch:
                    for idx in indices:
                        results[idx] = WeatherReading(
                            wind_mph=None,
                            rain_in_hr=None,
                            snow_in_hr=None,
                            temperature_f=None,
                        )
                continue
            raise

        for (coord_key, indices), item_payload in zip(batch, payload_list):
            cache.set(
                _series_cache_key(coord_key[0], coord_key[1]),
                item_payload,
                CACHE_TTL_SECONDS,
            )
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

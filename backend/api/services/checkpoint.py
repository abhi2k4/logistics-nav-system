"""Geometry interpolation for ETA-synced route checkpoints."""

import math
from dataclasses import dataclass
from datetime import datetime, timedelta

EARTH_RADIUS_MILES = 3958.7613


@dataclass(frozen=True)
class Coordinate:
    lat: float
    lng: float


@dataclass(frozen=True)
class SampledCheckpoint:
    index: int
    mile_marker: float
    segment_miles: float
    lat: float
    lng: float
    eta: datetime
    eta_offset_hours: float


def haversine_miles(a: Coordinate, b: Coordinate) -> float:
    lat1 = math.radians(a.lat)
    lat2 = math.radians(b.lat)
    dlat = math.radians(b.lat - a.lat)
    dlng = math.radians(b.lng - a.lng)
    s = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    )
    return 2.0 * EARTH_RADIUS_MILES * math.atan2(math.sqrt(s), math.sqrt(1.0 - s))


def _cumulative_distances(geometry: list[Coordinate]) -> list[float]:
    cumulative = [0.0]
    for i in range(1, len(geometry)):
        cumulative.append(
            cumulative[-1] + haversine_miles(geometry[i - 1], geometry[i])
        )
    return cumulative


def _interpolate_along_geometry(
    geometry: list[Coordinate],
    cumulative: list[float],
    target_miles: float,
) -> Coordinate:
    if target_miles <= 0 or len(geometry) == 1:
        return geometry[0]
    if target_miles >= cumulative[-1]:
        return geometry[-1]

    for i in range(1, len(cumulative)):
        if cumulative[i] >= target_miles:
            seg_start = cumulative[i - 1]
            seg_len = cumulative[i] - seg_start
            t = (target_miles - seg_start) / seg_len if seg_len > 0 else 0.0
            a = geometry[i - 1]
            b = geometry[i]
            return Coordinate(
                lat=a.lat + (b.lat - a.lat) * t,
                lng=a.lng + (b.lng - a.lng) * t,
            )
    return geometry[-1]


def sample_checkpoints(
    geometry: list[Coordinate],
    total_distance_miles: float,
    total_duration_sec: float,
    departure_dt: datetime,
    interval_miles: int,
) -> list[SampledCheckpoint]:
    """Generate ETA-adjusted checkpoints every `interval_miles` along a polyline."""
    if not geometry:
        raise ValueError("Route geometry must contain at least one coordinate.")
    if interval_miles <= 0:
        raise ValueError("interval_miles must be positive.")

    cumulative = _cumulative_distances(geometry)
    geom_total = cumulative[-1]
    effective_total = max(total_distance_miles, 0.01)

    checkpoints: list[SampledCheckpoint] = []
    mile = 0.0
    prev_mile = 0.0
    idx = 0

    while True:
        clamped_mile = min(mile, effective_total)
        fraction = clamped_mile / effective_total
        coord = _interpolate_along_geometry(geometry, cumulative, fraction * geom_total)
        offset_sec = total_duration_sec * fraction
        eta_dt = departure_dt + timedelta(seconds=offset_sec)

        checkpoints.append(
            SampledCheckpoint(
                index=idx,
                mile_marker=round(clamped_mile, 1),
                segment_miles=round(0.0 if idx == 0 else clamped_mile - prev_mile, 1),
                lat=round(coord.lat, 5),
                lng=round(coord.lng, 5),
                eta=eta_dt,
                eta_offset_hours=round(offset_sec / 3600.0, 2),
            )
        )

        if clamped_mile >= effective_total:
            break
        prev_mile = clamped_mile
        mile += float(interval_miles)
        idx += 1

    return checkpoints

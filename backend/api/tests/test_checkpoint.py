"""Tests for checkpoint geometry interpolation and ETA calculations."""

from datetime import datetime, timezone

from api.services.checkpoint import Coordinate, sample_checkpoints


def test_sample_checkpoints_interval_and_eta():
    geom = [Coordinate(41.8781, -87.6298), Coordinate(41.8781, -90.0)]
    dep = datetime(2027, 1, 1, 12, 0, tzinfo=timezone.utc)

    cps = sample_checkpoints(
        geometry=geom,
        total_distance_miles=100.0,
        total_duration_sec=7200.0,  # 2 hours
        departure_dt=dep,
        interval_miles=25,
    )

    assert [cp.mile_marker for cp in cps] == [0.0, 25.0, 50.0, 75.0, 100.0]
    assert cps[0].eta == dep
    assert cps[2].eta_offset_hours == 1.0
    assert cps[4].eta_offset_hours == 2.0
    assert cps[2].lng < cps[0].lng
    assert cps[2].lng > cps[4].lng
    assert cps[0].segment_miles == 0.0
    assert sum(cp.segment_miles for cp in cps) == 100.0

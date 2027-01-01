"""Serializer validation and mocked endpoint contract tests."""

import json
from unittest.mock import patch

import pytest

from api.services.checkpoint import Coordinate
from api.services.risk import WeatherReading
from api.services.routing import GeocodedPlace, RawRoute


@pytest.mark.django_db
def test_health_check_returns_ok(client):
    response = client.get("/api/health/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.django_db
def test_routes_rejects_invalid_interval(client):
    response = client.post(
        "/api/routes/",
        data=json.dumps(
            {
                "origin": "Chicago, IL",
                "destination": "Denver, CO",
                "departureIso": "2027-01-01T12:00:00Z",
                "loadWeightLb": 35000,
                "sampleIntervalMiles": 17,
            }
        ),
        content_type="application/json",
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_REQUEST"


@pytest.mark.django_db
def test_routes_returns_ranked_payload(client):
    fake_origin = GeocodedPlace("Chicago, IL", "Chicago, IL", 41.88, -87.63)
    fake_dest = GeocodedPlace("Denver, CO", "Denver, CO", 39.74, -104.99)
    fake_routes = [
        RawRoute(
            "r1",
            "I-80",
            "I-80",
            "North",
            100.0,
            3600.0,
            [Coordinate(41.88, -87.63), Coordinate(39.74, -104.99)],
        ),
        RawRoute(
            "r2",
            "I-70",
            "I-70",
            "South",
            110.0,
            4200.0,
            [Coordinate(41.88, -87.63), Coordinate(39.74, -104.99)],
        ),
    ]

    with (
        patch(
            "api.services.planner.geocode_place", side_effect=[fake_origin, fake_dest]
        ),
        patch("api.services.planner.fetch_three_routes", return_value=fake_routes),
        patch(
            "api.services.planner.fetch_batched_weather",
            side_effect=lambda q: [WeatherReading(12.0, 0.0, 0.0, 50.0) for _ in q],
        ),
        patch(
            "api.services.heatmap.fetch_batched_weather",
            side_effect=lambda q: [WeatherReading(18.0, 0.0, 0.0, 48.0) for _ in q],
        ),
    ):
        response = client.post(
            "/api/routes/",
            data=json.dumps(
                {
                    "origin": "Chicago, IL",
                    "destination": "Denver, CO",
                    "departureIso": "2027-01-01T12:00:00Z",
                    "loadWeightLb": 38000,
                    "truckLengthFt": 53,
                    "sampleIntervalMiles": 50,
                }
            ),
            content_type="application/json",
        )

    assert response.status_code == 200
    body = response.json()
    assert body["dataSource"] == "live"
    assert body["truckLengthFt"] == 53
    assert len(body["routes"]) == 2
    assert body["routes"][0]["isRecommended"] is True
    assert len(body["heatmapSlices"]) == 49

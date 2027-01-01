"""Exact boundary and tie-breaking tests for Spotter PDF risk rules."""

import pytest

from api.services.risk import (
    RiskLevel,
    RouteSummary,
    WeatherReading,
    classify_rain_risk,
    classify_risk,
    classify_snow_risk,
    classify_wind_risk,
    route_sort_key,
)


@pytest.mark.parametrize(
    "wind_mph,expected",
    [
        (0.0, RiskLevel.LOW),
        (24.9, RiskLevel.LOW),
        (25.0, RiskLevel.MODERATE),
        (34.9, RiskLevel.MODERATE),
        (35.0, RiskLevel.HIGH),
        (44.9, RiskLevel.HIGH),
        (45.0, RiskLevel.SEVERE),
        (54.9, RiskLevel.SEVERE),
        (55.0, RiskLevel.NO_TRAVEL),
        (80.0, RiskLevel.NO_TRAVEL),
    ],
)
def test_wind_threshold_boundaries(wind_mph, expected):
    assert classify_wind_risk(wind_mph) == expected


@pytest.mark.parametrize(
    "rain,expected",
    [
        (0.09, RiskLevel.LOW),
        (0.10, RiskLevel.MODERATE),
        (0.24, RiskLevel.MODERATE),
        (0.25, RiskLevel.HIGH),
        (0.49, RiskLevel.HIGH),
        (0.50, RiskLevel.SEVERE),
        (1.00, RiskLevel.SEVERE),
        (1.01, RiskLevel.NO_TRAVEL),
    ],
)
def test_rain_threshold_boundaries(rain, expected):
    assert classify_rain_risk(rain) == expected


@pytest.mark.parametrize(
    "snow,expected",
    [
        (0.49, RiskLevel.LOW),
        (0.50, RiskLevel.MODERATE),
        (0.99, RiskLevel.MODERATE),
        (1.00, RiskLevel.HIGH),
        (1.99, RiskLevel.HIGH),
        (2.00, RiskLevel.SEVERE),
        (3.00, RiskLevel.SEVERE),
        (3.01, RiskLevel.NO_TRAVEL),
    ],
)
def test_snow_threshold_boundaries(snow, expected):
    assert classify_snow_risk(snow) == expected


def test_load_override_boundaries():
    # >=55 mph -> No Travel for ANY load
    res_any = classify_risk(WeatherReading(55.0, 0.0, 0.0), load_weight_lbs=10_000)
    assert res_any.level == RiskLevel.NO_TRAVEL

    # 45–54 mph + <=30,000 lb -> Severe (not escalated)
    res_30k = classify_risk(WeatherReading(50.0, 0.0, 0.0), load_weight_lbs=30_000)
    assert res_30k.level == RiskLevel.SEVERE
    assert res_30k.load_override is False

    # 45–54 mph + >30,000 lb -> No Travel (escalated)
    res_over_30k = classify_risk(WeatherReading(50.0, 0.0, 0.0), load_weight_lbs=30_001)
    assert res_over_30k.level == RiskLevel.NO_TRAVEL
    assert res_over_30k.load_override is True

    # 35–44 mph + <=40,000 lb -> High (not escalated)
    res_40k = classify_risk(WeatherReading(40.0, 0.0, 0.0), load_weight_lbs=40_000)
    assert res_40k.level == RiskLevel.HIGH
    assert res_40k.load_override is False

    # 35–44 mph + >40,000 lb -> Severe (escalated)
    res_over_40k = classify_risk(WeatherReading(40.0, 0.0, 0.0), load_weight_lbs=40_001)
    assert res_over_40k.level == RiskLevel.SEVERE
    assert res_over_40k.load_override is True


def test_missing_weather_returns_unknown_never_skipped():
    res = classify_risk(WeatherReading(None, 0.0, 0.0), load_weight_lbs=35_000)
    assert res.level == RiskLevel.UNKNOWN


def test_high_profile_advisory_is_non_scoring():
    # 53 ft + 28 mph -> advisory present, official PDF level remains MODERATE (score 1)
    long_rig = classify_risk(
        WeatherReading(28.0, 0.0, 0.0), load_weight_lbs=18_000, truck_length_ft=53.0
    )
    assert long_rig.level == RiskLevel.MODERATE
    assert long_rig.score == 1
    assert long_rig.high_profile_advisory is not None
    assert "light 53 ft" in long_rig.high_profile_advisory

    # 48 ft + 28 mph -> no high-profile advisory
    short_rig = classify_risk(
        WeatherReading(28.0, 0.0, 0.0), load_weight_lbs=18_000, truck_length_ft=48.0
    )
    assert short_rig.high_profile_advisory is None

    # 53 ft + 24.9 mph -> below Moderate wind threshold, no advisory
    calm = classify_risk(
        WeatherReading(24.9, 0.0, 0.0), load_weight_lbs=18_000, truck_length_ft=53.0
    )
    assert calm.high_profile_advisory is None


def test_route_ranking_tie_breaking():
    def summary(nt=0, sev=0, hi=0, avg=0.0):
        return RouteSummary(
            low_miles=100,
            moderate_miles=0,
            high_miles=hi,
            severe_miles=sev,
            no_travel_miles=nt,
            unknown_miles=0,
            average_risk_score=avg,
            max_risk_level=RiskLevel.LOW,
            peak_wind_mph=10,
            peak_rain_in_hr=0,
            peak_snow_in_hr=0,
            dominant_weather="clear",
        )

    assert route_sort_key(summary(nt=0, sev=50), 10_000) < route_sort_key(
        summary(nt=10, sev=0), 1_000
    )
    assert route_sort_key(summary(sev=0, hi=100), 10_000) < route_sort_key(
        summary(sev=25, hi=0), 5_000
    )
    assert route_sort_key(summary(hi=25, avg=0.9), 10_000) < route_sort_key(
        summary(hi=50, avg=0.2), 5_000
    )
    assert route_sort_key(summary(hi=25, avg=0.3), 10_000) < route_sort_key(
        summary(hi=25, avg=0.5), 5_000
    )
    assert route_sort_key(summary(hi=25, avg=0.3), 5_000) < route_sort_key(
        summary(hi=25, avg=0.3), 6_000
    )

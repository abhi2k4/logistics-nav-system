"""Deterministic weather risk classification for commercial freight."""

from dataclasses import dataclass
from enum import Enum

# Assessment PDF thresholds (wind mph, rain in/hr, snow in/hr)
WIND_MODERATE_MPH = 25.0
WIND_HIGH_MPH = 35.0
WIND_SEVERE_MPH = 45.0
WIND_NO_TRAVEL_MPH = 55.0

RAIN_MODERATE_IN_HR = 0.10
RAIN_HIGH_IN_HR = 0.25
RAIN_SEVERE_IN_HR = 0.50
RAIN_NO_TRAVEL_IN_HR = 1.00

SNOW_MODERATE_IN_HR = 0.5
SNOW_HIGH_IN_HR = 1.0
SNOW_SEVERE_IN_HR = 2.0
SNOW_NO_TRAVEL_IN_HR = 3.0

# Load-weight escalation thresholds (lbs)
LOAD_NO_TRAVEL_WIND_LBS = 30_000.0
LOAD_SEVERE_WIND_LBS = 40_000.0


class RiskLevel(str, Enum):
    UNKNOWN = "unknown"
    LOW = "low"
    MODERATE = "moderate"
    HIGH = "high"
    SEVERE = "severe"
    NO_TRAVEL = "no_travel"


RISK_SCORE: dict[RiskLevel, int] = {
    RiskLevel.UNKNOWN: -1,
    RiskLevel.LOW: 0,
    RiskLevel.MODERATE: 1,
    RiskLevel.HIGH: 2,
    RiskLevel.SEVERE: 3,
    RiskLevel.NO_TRAVEL: 4,
}


@dataclass(frozen=True)
class WeatherReading:
    wind_mph: float | None
    rain_in_hr: float | None
    snow_in_hr: float | None
    temperature_f: float | None = None


@dataclass(frozen=True)
class RiskResult:
    level: RiskLevel
    base_level: RiskLevel
    score: int
    wind_level: RiskLevel
    rain_level: RiskLevel
    snow_level: RiskLevel
    dominant_factor: str
    load_override: bool
    escalation_reason: str | None
    high_profile_advisory: str | None = None


@dataclass(frozen=True)
class RouteSummary:
    low_miles: float
    moderate_miles: float
    high_miles: float
    severe_miles: float
    no_travel_miles: float
    unknown_miles: float
    average_risk_score: float
    max_risk_level: RiskLevel
    peak_wind_mph: float
    peak_rain_in_hr: float
    peak_snow_in_hr: float
    dominant_weather: str
    high_profile_advisory_count: int = 0


def classify_wind_risk(wind_mph: float) -> RiskLevel:
    if wind_mph >= WIND_NO_TRAVEL_MPH:
        return RiskLevel.NO_TRAVEL
    if wind_mph >= WIND_SEVERE_MPH:
        return RiskLevel.SEVERE
    if wind_mph >= WIND_HIGH_MPH:
        return RiskLevel.HIGH
    if wind_mph >= WIND_MODERATE_MPH:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def classify_rain_risk(rain_in_hr: float) -> RiskLevel:
    if rain_in_hr > RAIN_NO_TRAVEL_IN_HR:
        return RiskLevel.NO_TRAVEL
    if rain_in_hr >= RAIN_SEVERE_IN_HR:
        return RiskLevel.SEVERE
    if rain_in_hr >= RAIN_HIGH_IN_HR:
        return RiskLevel.HIGH
    if rain_in_hr >= RAIN_MODERATE_IN_HR:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def classify_snow_risk(snow_in_hr: float) -> RiskLevel:
    if snow_in_hr > SNOW_NO_TRAVEL_IN_HR:
        return RiskLevel.NO_TRAVEL
    if snow_in_hr >= SNOW_SEVERE_IN_HR:
        return RiskLevel.SEVERE
    if snow_in_hr >= SNOW_HIGH_IN_HR:
        return RiskLevel.HIGH
    if snow_in_hr >= SNOW_MODERATE_IN_HR:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def _higher_risk(a: RiskLevel, b: RiskLevel) -> RiskLevel:
    return a if RISK_SCORE[a] >= RISK_SCORE[b] else b


def classify_risk(
    reading: WeatherReading,
    load_weight_lbs: float,
    truck_length_ft: float = 53.0,
) -> RiskResult:
    """Apply Spotter PDF thresholds and load-weight wind overrides."""
    if (
        reading.wind_mph is None
        or reading.rain_in_hr is None
        or reading.snow_in_hr is None
    ):
        return RiskResult(
            level=RiskLevel.UNKNOWN,
            base_level=RiskLevel.UNKNOWN,
            score=RISK_SCORE[RiskLevel.UNKNOWN],
            wind_level=RiskLevel.UNKNOWN,
            rain_level=RiskLevel.UNKNOWN,
            snow_level=RiskLevel.UNKNOWN,
            dominant_factor="unknown",
            load_override=False,
            escalation_reason="Incomplete forecast reading at checkpoint.",
        )

    wind_level = classify_wind_risk(reading.wind_mph)
    rain_level = classify_rain_risk(reading.rain_in_hr)
    snow_level = classify_snow_risk(reading.snow_in_hr)

    base_level = _higher_risk(_higher_risk(wind_level, rain_level), snow_level)
    level = base_level
    load_override = False
    reason: str | None = None

    # ≥55 mph wind triggers No Travel regardless of load (assessment PDF, Load Rules)
    if reading.wind_mph >= WIND_NO_TRAVEL_MPH:
        level = RiskLevel.NO_TRAVEL
        reason = f"Wind {round(reading.wind_mph)} mph (≥55 mph limit for any load)"
    # 45–54 mph + >30,000 lb -> No Travel (assessment PDF, Load Rules)
    elif (
        reading.wind_mph >= WIND_SEVERE_MPH
        and load_weight_lbs > LOAD_NO_TRAVEL_WIND_LBS
    ):
        load_override = RISK_SCORE[level] < RISK_SCORE[RiskLevel.NO_TRAVEL]
        level = RiskLevel.NO_TRAVEL
        reason = (
            f"{round(reading.wind_mph)} mph wind + {int(load_weight_lbs):,} lb "
            f"(>30k lb) → No Travel ({int(truck_length_ft)} ft rig)"
        )
    # 35–44 mph + >40,000 lb -> Severe (assessment PDF, Load Rules)
    elif reading.wind_mph >= WIND_HIGH_MPH and load_weight_lbs > LOAD_SEVERE_WIND_LBS:
        if RISK_SCORE[level] < RISK_SCORE[RiskLevel.SEVERE]:
            load_override = True
            level = RiskLevel.SEVERE
        reason = (
            f"{round(reading.wind_mph)} mph wind + {int(load_weight_lbs):,} lb "
            f"(>40k lb) → Severe ({int(truck_length_ft)} ft rig)"
        )

    dominant_factor = "clear"
    base_score = RISK_SCORE[base_level]
    if base_score > 0:
        if RISK_SCORE[snow_level] == base_score:
            dominant_factor = "snow"
        elif RISK_SCORE[rain_level] == base_score:
            dominant_factor = "rain"
        else:
            dominant_factor = "wind"
    elif reading.snow_in_hr >= 0.1:
        dominant_factor = "snow"
    elif reading.rain_in_hr >= 0.03:
        dominant_factor = "rain"
    elif reading.wind_mph >= 15.0:
        dominant_factor = "wind"

    # Non-scoring high-profile wind advisory for ≥53 ft trailers (never alters PDF risk level/score)
    high_profile_advisory: str | None = None
    if truck_length_ft >= 53.0 and reading.wind_mph >= WIND_MODERATE_MPH:
        sail_area = round(truck_length_ft * 8.5)
        if load_weight_lbs < 20_000:
            high_profile_advisory = (
                f"High-profile advisory: light {int(truck_length_ft)} ft rig "
                f"(~{sail_area} sq ft) is extra sensitive to {round(reading.wind_mph)} mph gusts."
            )
        else:
            high_profile_advisory = (
                f"High-profile advisory: {int(truck_length_ft)} ft rig "
                f"(~{sail_area} sq ft) in {round(reading.wind_mph)} mph crosswinds."
            )

    return RiskResult(
        level=level,
        base_level=base_level,
        score=RISK_SCORE[level],
        wind_level=wind_level,
        rain_level=rain_level,
        snow_level=snow_level,
        dominant_factor=dominant_factor,
        load_override=load_override,
        escalation_reason=reason,
        high_profile_advisory=high_profile_advisory,
    )


def summarize_route_risk(
    scored_segments: list[tuple[float, WeatherReading, RiskResult]],
) -> RouteSummary:
    """Aggregate checkpoint risk exposure weighted by segment mileage."""
    buckets = {
        RiskLevel.LOW: 0.0,
        RiskLevel.MODERATE: 0.0,
        RiskLevel.HIGH: 0.0,
        RiskLevel.SEVERE: 0.0,
        RiskLevel.NO_TRAVEL: 0.0,
        RiskLevel.UNKNOWN: 0.0,
    }
    weighted_score = 0.0
    known_miles = 0.0
    max_level = RiskLevel.LOW
    peak_wind = 0.0
    peak_rain = 0.0
    peak_snow = 0.0
    advisory_count = 0
    factor_weights = {"clear": 0.0, "wind": 0.0, "rain": 0.0, "snow": 0.0}

    for miles, reading, risk in scored_segments:
        buckets[risk.level] += miles
        if risk.high_profile_advisory:
            advisory_count += 1
        if risk.level != RiskLevel.UNKNOWN:
            weighted_score += risk.score * miles
            known_miles += miles
            if RISK_SCORE[risk.level] > RISK_SCORE[max_level]:
                max_level = risk.level
            peak_wind = max(peak_wind, reading.wind_mph or 0.0)
            peak_rain = max(peak_rain, reading.rain_in_hr or 0.0)
            peak_snow = max(peak_snow, reading.snow_in_hr or 0.0)
            key = (
                risk.dominant_factor
                if risk.dominant_factor in factor_weights
                else "clear"
            )
            factor_weights[key] += miles * (risk.score + 0.5)

    if known_miles == 0 and buckets[RiskLevel.UNKNOWN] > 0:
        max_level = RiskLevel.UNKNOWN

    dominant_weather = max(factor_weights, key=lambda k: factor_weights[k])
    avg_score = round(weighted_score / known_miles, 2) if known_miles > 0 else 0.0

    return RouteSummary(
        low_miles=round(buckets[RiskLevel.LOW], 1),
        moderate_miles=round(buckets[RiskLevel.MODERATE], 1),
        high_miles=round(buckets[RiskLevel.HIGH], 1),
        severe_miles=round(buckets[RiskLevel.SEVERE], 1),
        no_travel_miles=round(buckets[RiskLevel.NO_TRAVEL], 1),
        unknown_miles=round(buckets[RiskLevel.UNKNOWN], 1),
        average_risk_score=avg_score,
        max_risk_level=max_level,
        peak_wind_mph=round(peak_wind, 1),
        peak_rain_in_hr=round(peak_rain, 2),
        peak_snow_in_hr=round(peak_snow, 2),
        dominant_weather=dominant_weather,
        high_profile_advisory_count=advisory_count,
    )


def route_sort_key(
    summary: RouteSummary, duration_sec: float
) -> tuple[float, float, float, float, float]:
    """Ordered recommendation priority per assessment PDF (with No Travel safety gate)."""
    return (
        summary.no_travel_miles,
        summary.severe_miles,
        summary.high_miles,
        summary.average_risk_score,
        duration_sec,
    )

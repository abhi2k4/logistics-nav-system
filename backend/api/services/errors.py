"""Typed domain exceptions for backend service orchestration."""


class ServiceError(Exception):
    """Base error mapped directly to the API error envelope."""

    code: str = "SERVICE_ERROR"
    status_code: int = 502

    def __init__(
        self, message: str, code: str | None = None, status_code: int | None = None
    ):
        super().__init__(message)
        self.message = message
        if code is not None:
            self.code = code
        if status_code is not None:
            self.status_code = status_code


class GeocodingError(ServiceError):
    code = "GEOCODING_FAILED"
    status_code = 400


class RoutingServiceError(ServiceError):
    code = "ROUTING_FAILED"
    status_code = 502


class WeatherServiceError(ServiceError):
    code = "WEATHER_FAILED"
    status_code = 502

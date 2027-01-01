"""Thin DRF views delegating domain work to api/services/."""

from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import HeatmapRequestSerializer, RouteRequestSerializer
from .services.checkpoint import Coordinate
from .services.errors import ServiceError
from .services.heatmap import build_heatmap_slices
from .services.planner import plan_weather_routes


def _error_response(code: str, message: str, http_status: int) -> Response:
    return Response({"error": {"code": code, "message": message}}, status=http_status)


@api_view(["GET"])
def health_check(request):
    return Response({"status": "ok"})


class RoutesView(APIView):
    def post(self, request):
        serializer = RouteRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return _error_response(
                "INVALID_REQUEST", str(serializer.errors), status.HTTP_400_BAD_REQUEST
            )
        data = serializer.validated_data
        try:
            payload = plan_weather_routes(
                origin_query=data["origin"],
                destination_query=data["destination"],
                departure_dt=data["departureIso"],
                load_weight_lbs=data["loadWeightLb"],
                sample_interval_miles=int(data["sampleIntervalMiles"]),
                truck_length_ft=data.get("truckLengthFt", 53.0),
            )
            return Response(payload)
        except ServiceError as exc:
            return _error_response(exc.code, exc.message, exc.status_code)


class HeatmapView(APIView):
    def post(self, request):
        serializer = HeatmapRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return _error_response(
                "INVALID_REQUEST", str(serializer.errors), status.HTTP_400_BAD_REQUEST
            )
        data = serializer.validated_data
        coords = [Coordinate(lat=c["lat"], lng=c["lng"]) for c in data["coords"]]
        try:
            slices = build_heatmap_slices(
                all_route_coords=coords,
                departure_dt=data["departureIso"],
                load_weight_lbs=data["loadWeightLb"],
                truck_length_ft=data.get("truckLengthFt", 53.0),
            )
            return Response({"heatmapSlices": slices})
        except ServiceError as exc:
            return _error_response(exc.code, exc.message, exc.status_code)

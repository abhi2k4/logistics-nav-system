"""DRF request serializers enforcing strict API input contracts."""

from rest_framework import serializers


class RouteRequestSerializer(serializers.Serializer):
    origin = serializers.CharField(max_length=250)
    destination = serializers.CharField(max_length=250)
    departureIso = serializers.DateTimeField()
    loadWeightLb = serializers.FloatField(min_value=0, max_value=200_000)
    truckLengthFt = serializers.FloatField(
        min_value=16, max_value=80, default=53.0, required=False
    )
    sampleIntervalMiles = serializers.ChoiceField(choices=[10, 25, 50], default=25)


class HeatmapPointInputSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)


class HeatmapRequestSerializer(serializers.Serializer):
    coords = HeatmapPointInputSerializer(many=True, allow_empty=False)
    departureIso = serializers.DateTimeField()
    loadWeightLb = serializers.FloatField(min_value=0, max_value=200_000)
    truckLengthFt = serializers.FloatField(
        min_value=16, max_value=80, default=53.0, required=False
    )

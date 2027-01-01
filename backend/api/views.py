from rest_framework.decorators import api_view
from rest_framework.response import Response


@api_view(["GET"])
def health_check(request):
    return Response({"status": "ok"})


@api_view(["POST"])
def routes_stub(request):
    return Response({"detail": "Not implemented"}, status=501)


@api_view(["POST"])
def heatmap_stub(request):
    return Response({"detail": "Not implemented"}, status=501)

from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def _json_400(request, exception=None):
    return JsonResponse(
        {"error": {"code": "BAD_REQUEST", "message": "Invalid request."}}, status=400
    )


def _json_404(request, exception=None):
    return JsonResponse(
        {"error": {"code": "NOT_FOUND", "message": "Endpoint not found."}}, status=404
    )


def _json_500(request):
    return JsonResponse(
        {"error": {"code": "INTERNAL_ERROR", "message": "Unexpected server error."}},
        status=500,
    )


handler400 = _json_400
handler404 = _json_404
handler500 = _json_500

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("api.urls")),
]

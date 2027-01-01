from django.urls import path

from . import views

urlpatterns = [
    path("health/", views.health_check, name="health-check"),
    path("routes/", views.routes_stub, name="routes"),
    path("heatmap/", views.heatmap_stub, name="heatmap"),
]

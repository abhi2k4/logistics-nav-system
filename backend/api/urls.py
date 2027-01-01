from django.urls import path

from . import views

urlpatterns = [
    path("health/", views.health_check, name="health-check"),
    path("routes/", views.RoutesView.as_view(), name="routes"),
    path("heatmap/", views.HeatmapView.as_view(), name="heatmap"),
]

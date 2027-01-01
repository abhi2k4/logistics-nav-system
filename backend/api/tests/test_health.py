import pytest


@pytest.mark.django_db
def test_health_check_returns_ok(client):
    response = client.get("/api/health/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.django_db
def test_routes_stub_returns_501(client):
    response = client.post(
        "/api/routes/", data={}, content_type="application/json"
    )
    assert response.status_code == 501


@pytest.mark.django_db
def test_heatmap_stub_returns_501(client):
    response = client.post(
        "/api/heatmap/", data={}, content_type="application/json"
    )
    assert response.status_code == 501

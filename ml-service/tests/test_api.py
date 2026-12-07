"""ML service tests: model behaviour, rule layer and input validation."""

from fastapi.testclient import TestClient
import pytest

from app.main import app


@pytest.fixture(scope="module")
def client():
    # The context manager runs FastAPI's lifespan, which loads/trains the model.
    with TestClient(app) as test_client:
        yield test_client


def predict(client: TestClient, heart_rate: float, body_temperature: float, movement: float):
    response = client.post(
        "/predict",
        json={
            "heart_rate": heart_rate,
            "body_temperature": body_temperature,
            "movement": movement,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_health_reports_loaded_model(client):
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["model_loaded"] is True
    assert body["training_samples"] > 0
    assert body["features"] == ["heart_rate", "body_temperature", "movement"]


def test_normal_reading_is_not_an_anomaly(client):
    # Typical moderate activity: baseline mean is ~79 bpm, 36.78 C, 0.42 movement.
    body = predict(client, heart_rate=78, body_temperature=36.8, movement=0.45)
    assert body["is_anomaly"] is False
    assert body["anomaly_score"] < 0.5
    assert body["risk_level"] == "low"
    assert body["explanation"]


def test_critical_vitals_are_flagged_by_rules_and_ml(client):
    body = predict(client, heart_rate=172, body_temperature=39.8, movement=0.03)
    assert body["is_anomaly"] is True
    assert body["anomaly_score"] > 0.5
    assert body["risk_level"] == "critical"
    assert "heart_rate_critical" in body["triggered_rules"]
    assert "body_temperature_critical" in body["triggered_rules"]
    assert "Isolation Forest" in body["explanation"]
    assert "critical" in body["explanation"].lower()


def test_unusual_combination_is_detected_by_ml(client):
    # Each value alone is plausible, but a racing heart at complete rest is not:
    # the correlated baseline makes this combination rare.
    body = predict(client, heart_rate=128, body_temperature=37.1, movement=0.0)
    assert body["is_anomaly"] is True
    assert body["anomaly_score"] > 0.5
    assert "ml_anomaly" in body["triggered_rules"]
    assert body["risk_level"] in ("medium", "high", "critical")


def test_invalid_payload_is_rejected(client):
    response = client.post(
        "/predict",
        json={"heart_rate": 80, "body_temperature": 36.7, "movement": 1.7},
    )
    assert response.status_code == 422

    missing = client.post("/predict", json={"heart_rate": 80, "body_temperature": 36.7})
    assert missing.status_code == 422

"""FastAPI entrypoint for the SafeSense AI anomaly detection service."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException

from app.model import FEATURE_NAMES, AnomalyDetector
from app.schemas import HealthResponse, PredictionResponse, TelemetryInput

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("safesense.ml")

SERVICE_VERSION = "1.0.0"

detector: AnomalyDetector | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Load the persisted model once at startup (never per request)."""

    global detector
    detector = AnomalyDetector.load_or_train()
    logger.info("Model ready (trained_at=%s)", detector.trained_at)
    yield
    detector = None


app = FastAPI(
    title="SafeSense AI - ML Anomaly Detection",
    description="Isolation Forest based anomaly detection for industrial wearable telemetry.",
    version=SERVICE_VERSION,
    lifespan=lifespan,
)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok" if detector is not None else "starting",
        service="safesense-ml",
        version=SERVICE_VERSION,
        model_loaded=detector is not None,
        model_trained_at=detector.trained_at if detector else None,
        training_samples=detector.training_samples if detector else None,
        features=list(FEATURE_NAMES),
    )


@app.post("/predict", response_model=PredictionResponse)
def predict(payload: TelemetryInput) -> PredictionResponse:
    if detector is None:
        raise HTTPException(status_code=503, detail="Model is not loaded yet")

    prediction = detector.predict(
        heart_rate=payload.heart_rate,
        body_temperature=payload.body_temperature,
        movement=payload.movement,
    )
    return PredictionResponse(
        is_anomaly=prediction.is_anomaly,
        anomaly_score=prediction.anomaly_score,
        risk_level=prediction.risk_level,
        explanation=prediction.explanation,
        triggered_rules=list(prediction.triggered_rules),
    )

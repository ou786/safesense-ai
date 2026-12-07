"""Pydantic request/response contracts for the ML service."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

RiskLevel = Literal["low", "medium", "high", "critical"]


class TelemetryInput(BaseModel):
    """A single wearable reading.

    The worker id is accepted but not used as a model feature: the model scores
    the physiological pattern, not the identity of the worker.
    """

    model_config = ConfigDict(extra="ignore")

    worker_id: int | None = Field(default=None, ge=1)
    heart_rate: float = Field(..., ge=20, le=300, description="Heart rate in beats per minute")
    body_temperature: float = Field(..., ge=20, le=45, description="Core body temperature in Celsius")
    movement: float = Field(..., ge=0, le=1, description="Normalised movement intensity (0 = still, 1 = high activity)")


class PredictionResponse(BaseModel):
    is_anomaly: bool = Field(..., description="Isolation Forest verdict at its decision boundary")
    anomaly_score: float = Field(..., ge=0, le=1, description="0 = clearly normal, 0.5 = decision boundary, 1 = clearly abnormal")
    risk_level: RiskLevel = Field(..., description="Rule-based operational risk classification")
    explanation: str
    triggered_rules: list[str]


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    model_loaded: bool
    model_trained_at: str | None = None
    training_samples: int | None = None
    features: list[str]

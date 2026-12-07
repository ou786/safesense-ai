"""Isolation Forest training, persistence and inference.

Two deliberately separate layers live in this module:

1. **ML anomaly detection** - an Isolation Forest learns the joint distribution
   of (heart rate, body temperature, movement) from synthetic baseline data.
   It flags readings whose *combination* is rare, without any hardcoded limits.
2. **Rule-based risk classification** - transparent safety thresholds turn the
   ML verdict plus absolute vitals into a low/medium/high/critical risk level.
   Rules are auditable by a safety officer in a way a tree ensemble is not.

Keeping these layers apart matters: a reading can be statistically unusual but
not dangerous (e.g. very low movement during a break), and it can be dangerous
without being statistically rare (e.g. a heart rate of 175 bpm that the training
data happened to contain). Risk_level is therefore *not* just the ML output.
"""

from __future__ import annotations

import logging
import math
import os
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import IsolationForest

logger = logging.getLogger(__name__)

FEATURE_NAMES: tuple[str, ...] = ("heart_rate", "body_temperature", "movement")

DEFAULT_MODEL_PATH = Path(__file__).resolve().parent.parent / "model" / "isolation_forest.joblib"
MODEL_PATH = Path(os.getenv("MODEL_PATH", str(DEFAULT_MODEL_PATH)))
CONTAMINATION = float(os.getenv("MODEL_CONTAMINATION", "0.02"))
SEED = 42

# Maps the Isolation Forest decision function to a 0..1 score whose 0.5 point is
# the model's own decision boundary (decision == 0). Chosen so a typical flag
# sits around 0.6-0.9 instead of hugging 0/1.
SCORE_SIGMOID_SCALE = 12.0

# --- Transparent operational safety rules (not ML) ---------------------------
CRITICAL_HR_HIGH = 150.0
CRITICAL_HR_LOW = 42.0
CRITICAL_TEMP_HIGH = 39.5
CRITICAL_TEMP_LOW = 35.2
HIGH_HR = 130.0
HIGH_TEMP = 38.6
HIGH_SCORE = 0.75
MEDIUM_HR = 115.0
MEDIUM_TEMP = 38.0
IMMOBILE_MOVEMENT = 0.02

RISK_ORDER = {"low": 0, "medium": 1, "high": 2, "critical": 3}


@dataclass(frozen=True)
class Prediction:
    is_anomaly: bool
    anomaly_score: float
    risk_level: str
    explanation: str
    triggered_rules: tuple[str, ...]


def generate_baseline(n_samples: int = 8000, seed: int = SEED) -> pd.DataFrame:
    """Generate synthetic "normal" shift data for a mixed industrial workforce.

    Activity drives both heart rate and body temperature, so the model learns a
    *correlated* baseline. A high heart rate while standing still is therefore
    rare in the training data - which is exactly the pattern a safety system
    must catch, and something per-field threshold checks miss.
    """

    rng = np.random.default_rng(seed)
    activity = rng.beta(2.2, 3.0, n_samples)  # mostly light work, occasional heavy exertion
    heart_rate = 66.0 + 30.0 * activity + rng.normal(0.0, 5.5, n_samples)
    body_temperature = 36.55 + 0.55 * activity + rng.normal(0.0, 0.14, n_samples)
    movement = activity + rng.normal(0.0, 0.05, n_samples)

    return pd.DataFrame(
        {
            "heart_rate": np.clip(heart_rate, 50.0, 135.0).round(1),
            "body_temperature": np.clip(body_temperature, 35.8, 37.8).round(2),
            "movement": np.clip(movement, 0.0, 1.0).round(3),
        }
    )


def train_model(
    n_samples: int = 8000,
    contamination: float = CONTAMINATION,
    seed: int = SEED,
) -> dict[str, Any]:
    """Fit a fresh Isolation Forest and return a self-contained artifact dict."""

    frame = generate_baseline(n_samples=n_samples, seed=seed)
    features = frame[list(FEATURE_NAMES)].to_numpy(dtype=float)

    model = IsolationForest(
        n_estimators=200,
        contamination=contamination,
        max_samples="auto",
        random_state=seed,
        n_jobs=1,
    )
    model.fit(features)

    decisions = model.decision_function(features)
    feature_stats = {
        name: {
            "mean": float(frame[name].mean()),
            # ddof=0 keeps the value identical to sklearn's StandardScaler
            "std": float(frame[name].std(ddof=0)) or 1.0,
        }
        for name in FEATURE_NAMES
    }

    return {
        "model": model,
        "feature_names": list(FEATURE_NAMES),
        "feature_stats": feature_stats,
        "decision_median": float(np.median(decisions)),
        "decision_p01": float(np.percentile(decisions, 1)),
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "training_samples": int(n_samples),
        "contamination": float(contamination),
        "sklearn_version": sklearn.__version__,
        "score_sigmoid_scale": SCORE_SIGMOID_SCALE,
    }


def save_artifact(artifact: dict[str, Any], path: Path = MODEL_PATH) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, path)
    return path


class AnomalyDetector:
    """Holds one trained model in memory; inference is a cheap predict call."""

    def __init__(self, artifact: dict[str, Any]) -> None:
        self._artifact = artifact

    # --- lifecycle ---------------------------------------------------------
    @classmethod
    def load(cls, path: Path = MODEL_PATH) -> "AnomalyDetector":
        return cls(joblib.load(path))

    @classmethod
    def load_or_train(cls, path: Path = MODEL_PATH) -> "AnomalyDetector":
        if path.exists():
            try:
                detector = cls.load(path)
                logger.info(
                    "Loaded Isolation Forest from %s (trained_at=%s)",
                    path,
                    detector.trained_at,
                )
                return detector
            except Exception:  # corrupt/incompatible artifact -> retrain
                logger.exception("Could not load model artifact at %s; retraining", path)

        logger.info("No usable model artifact found; training a new Isolation Forest")
        artifact = train_model()
        save_artifact(artifact, path)
        logger.info("Trained model on %s synthetic samples in %s", artifact["training_samples"], path)
        return cls(artifact)

    # --- metadata ----------------------------------------------------------
    @property
    def model(self) -> IsolationForest:
        return self._artifact["model"]

    @property
    def trained_at(self) -> str:
        return str(self._artifact["trained_at"])

    @property
    def training_samples(self) -> int:
        return int(self._artifact["training_samples"])

    @property
    def feature_stats(self) -> dict[str, dict[str, float]]:
        return self._artifact["feature_stats"]

    # --- inference ---------------------------------------------------------
    def _score(self, decision: float) -> float:
        return float(1.0 / (1.0 + math.exp(SCORE_SIGMOID_SCALE * decision)))

    def predict(
        self,
        heart_rate: float,
        body_temperature: float,
        movement: float,
    ) -> Prediction:
        features = np.array([[heart_rate, body_temperature, movement]], dtype=float)
        decision = float(self.model.decision_function(features)[0])
        score = round(self._score(decision), 4)
        is_anomaly = decision < 0  # equivalent to model.predict() == -1

        risk_level, rules, reasons = classify_risk(
            heart_rate=heart_rate,
            body_temperature=body_temperature,
            movement=movement,
            is_anomaly=is_anomaly,
            score=score,
            feature_stats=self.feature_stats,
        )

        if is_anomaly:
            reasons.insert(
                0,
                f"Isolation Forest found an unusual combination of vitals "
                f"(anomaly score {score:.2f}; 0.50 is the model boundary).",
            )
        elif not reasons:
            reasons.append("All vitals are inside the learned normal range and no safety rule triggered.")

        return Prediction(
            is_anomaly=is_anomaly,
            anomaly_score=score,
            risk_level=risk_level,
            explanation=" ".join(reasons),
            triggered_rules=tuple(rules),
        )


def classify_risk(
    heart_rate: float,
    body_temperature: float,
    movement: float,
    is_anomaly: bool,
    score: float,
    feature_stats: dict[str, dict[str, float]],
) -> tuple[str, list[str], list[str]]:
    """Apply auditable safety rules on top of the ML verdict."""

    risk = "low"
    rules: list[str] = []
    reasons: list[str] = []

    def elevate(level: str) -> None:
        nonlocal risk
        if RISK_ORDER[level] > RISK_ORDER[risk]:
            risk = level

    if heart_rate >= CRITICAL_HR_HIGH:
        rules.append("heart_rate_critical")
        elevate("critical")
        reasons.append(f"Heart rate {heart_rate:.0f} bpm is above the critical limit of {CRITICAL_HR_HIGH:.0f} bpm.")
    elif heart_rate <= CRITICAL_HR_LOW:
        rules.append("heart_rate_critical_low")
        elevate("critical")
        reasons.append(f"Heart rate {heart_rate:.0f} bpm is below the critical limit of {CRITICAL_HR_LOW:.0f} bpm.")
    elif heart_rate >= HIGH_HR:
        rules.append("heart_rate_high")
        elevate("high")
        reasons.append(f"Heart rate {heart_rate:.0f} bpm exceeds the high-risk limit of {HIGH_HR:.0f} bpm.")
    elif heart_rate >= MEDIUM_HR:
        rules.append("heart_rate_elevated")
        elevate("medium")
        reasons.append(f"Heart rate {heart_rate:.0f} bpm is elevated (>= {MEDIUM_HR:.0f} bpm).")

    if body_temperature >= CRITICAL_TEMP_HIGH:
        rules.append("body_temperature_critical")
        elevate("critical")
        reasons.append(
            f"Body temperature {body_temperature:.1f} C is above the critical limit of {CRITICAL_TEMP_HIGH:.1f} C."
        )
    elif body_temperature <= CRITICAL_TEMP_LOW:
        rules.append("body_temperature_critical_low")
        elevate("critical")
        reasons.append(
            f"Body temperature {body_temperature:.1f} C is below the critical limit of {CRITICAL_TEMP_LOW:.1f} C."
        )
    elif body_temperature >= HIGH_TEMP:
        rules.append("body_temperature_high")
        elevate("high")
        reasons.append(
            f"Body temperature {body_temperature:.1f} C exceeds the high-risk limit of {HIGH_TEMP:.1f} C."
        )
    elif body_temperature >= MEDIUM_TEMP:
        rules.append("body_temperature_elevated")
        elevate("medium")
        reasons.append(f"Body temperature {body_temperature:.1f} C is elevated (>= {MEDIUM_TEMP:.1f} C).")

    if movement <= IMMOBILE_MOVEMENT and heart_rate >= MEDIUM_HR:
        rules.append("immobility_with_elevated_heart_rate")
        elevate("high")
        reasons.append(
            "No meaningful movement detected while heart rate is elevated - possible collapse or heat stress."
        )

    if is_anomaly:
        rules.append("ml_anomaly")
        elevate("high" if score >= HIGH_SCORE else "medium")

    # Model-agnostic explanation: how far each vital sits from the training
    # distribution, in standard deviations.
    deviations: list[tuple[float, str]] = []
    labels = {
        "heart_rate": ("Heart rate", "bpm", "{:.0f}"),
        "body_temperature": ("Body temperature", "C", "{:.1f}"),
        "movement": ("Movement", "", "{:.2f}"),
    }
    values = {"heart_rate": heart_rate, "body_temperature": body_temperature, "movement": movement}
    for name, value in values.items():
        stats = feature_stats.get(name)
        if not stats:
            continue
        z = (value - stats["mean"]) / stats["std"]
        if abs(z) >= 2.5:
            label, unit, fmt = labels[name]
            direction = "above" if z > 0 else "below"
            deviations.append(
                (
                    abs(z),
                    f"{label} {fmt.format(value)} {unit}".strip()
                    + f" is {abs(z):.1f} sigma {direction} the baseline mean.",
                )
            )
    for _, text in sorted(deviations, reverse=True)[:2]:
        reasons.append(text)

    return risk, rules, reasons

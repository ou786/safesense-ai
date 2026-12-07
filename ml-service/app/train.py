"""CLI to (re)train the Isolation Forest artifact.

Usage (from ml-service/):
    python -m app.train
"""

from app.model import MODEL_PATH, save_artifact, train_model


def main() -> None:
    artifact = train_model()
    path = save_artifact(artifact)
    print(
        f"Trained Isolation Forest on {artifact['training_samples']} baseline samples\n"
        f"  contamination: {artifact['contamination']}\n"
        f"  features:      {', '.join(artifact['feature_names'])}\n"
        f"  saved to:      {path}"
    )


if __name__ == "__main__":
    main()

import os
from pathlib import Path

import firebase_admin
from firebase_admin import credentials, auth


# Backend root directory
BACKEND_DIR = Path(__file__).resolve().parents[2]

# Read service account path from environment, otherwise use default file
service_account_path = os.getenv(
    "FIREBASE_SERVICE_ACCOUNT_PATH",
    str(BACKEND_DIR / "firebase-service-account.json"),
)

service_account_file = Path(service_account_path)

if not service_account_file.is_absolute():
    service_account_file = BACKEND_DIR / service_account_file

if not service_account_file.exists():
    raise FileNotFoundError(
        f"Firebase service account file not found: {service_account_file}"
    )

# Initialize Firebase only once
try:
    firebase_app = firebase_admin.get_app()
except ValueError:
    firebase_credentials = credentials.Certificate(str(service_account_file))
    firebase_app = firebase_admin.initialize_app(firebase_credentials)


def verify_firebase_id_token(id_token: str) -> dict:
    """Verify Firebase ID token and return decoded token claims."""
    return auth.verify_id_token(id_token, app=firebase_app)
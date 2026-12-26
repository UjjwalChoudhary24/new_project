"""Tests verifying /docs, /redoc, and /openapi.json fail closed and enforce Basic Auth."""

from unittest.mock import patch

from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import Settings


def test_api_docs_fail_closed_when_password_not_configured(client: TestClient) -> None:
    locked_settings = Settings(docs_auth_enabled=True, docs_password=None)
    with patch("app.main.get_settings", return_value=locked_settings):
        for path in ("/docs", "/redoc", "/openapi.json"):
            res = client.get(path)
            assert res.status_code == 403, f"{path} returned {res.status_code}"


def test_api_docs_enforce_basic_auth_credentials(client: TestClient) -> None:
    cfg = Settings(
        docs_auth_enabled=True,
        docs_username="owner",
        docs_password=SecretStr("SuperSecretDocsPass!99"),
    )
    with patch("app.main.get_settings", return_value=cfg):
        for path in ("/docs", "/redoc", "/openapi.json"):
            # Missing credentials -> 401 with Basic challenge
            unauth = client.get(path)
            assert unauth.status_code == 401
            assert "Basic" in unauth.headers.get("www-authenticate", "")

            # Wrong password -> 401
            wrong = client.get(path, auth=("owner", "WrongPassword"))
            assert wrong.status_code == 401

            # Wrong username -> 401
            wrong_user = client.get(path, auth=("hacker", "SuperSecretDocsPass!99"))
            assert wrong_user.status_code == 401

            # Correct credentials -> 200
            ok = client.get(path, auth=("owner", "SuperSecretDocsPass!99"))
            assert ok.status_code == 200

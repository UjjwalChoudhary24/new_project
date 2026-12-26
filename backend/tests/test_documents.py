"""Slice 1.4 tests for secure document upload, storage, parsing, isolation, and deletion."""

import io
from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

import docx
import fitz
import httpx
import pytest
from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import Settings
from app.core.database import Base, get_db
from app.main import create_app
from app.services.storage_service import LocalPrivateStorage
from tests.helpers import register_verified_user, reset_auth_limiters

_active_sf: async_sessionmaker[AsyncSession] | None = None


def _enable_sqlite_fks(engine: AsyncEngine) -> None:
    @event.listens_for(engine.sync_engine, "connect")
    def _set_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def _make_sample_pdf(text: str | None) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    if text:
        page.insert_text((72, 72), text, fontsize=11)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def _make_sample_docx() -> bytes:
    document = docx.Document()
    document.add_heading("Priya Nair", level=1)
    document.add_paragraph("Summary: Backend engineer specializing in Python and PostgreSQL.")
    document.add_paragraph("Experience: Built FastAPI microservices and automated tests.")
    document.add_paragraph("Projects: HireProof AI resume intelligence platform.")
    table = document.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Skills"
    table.cell(0, 1).text = "Python, FastAPI, PostgreSQL"
    table.cell(1, 0).text = "Education"
    table.cell(1, 1).text = "B.Tech Computer Science"
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


@pytest.fixture
async def doc_env(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> AsyncGenerator[tuple[httpx.AsyncClient, Path], None]:
    storage_dir = tmp_path / "private_uploads"
    storage_dir.mkdir()
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'docs.db'}"

    test_settings = Settings(
        local_storage_path=str(storage_dir),
        max_upload_size_mb=1,
    )
    monkeypatch.setattr("app.api.v1.documents.get_settings", lambda: test_settings)
    monkeypatch.setattr("app.services.storage_service.get_settings", lambda: test_settings)

    engine = create_async_engine(db_url)
    _enable_sqlite_fks(engine)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    global _active_sf
    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    _active_sf = session_factory
    reset_auth_limiters()
    app = create_app()

    async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    ) as client:
        yield client, storage_dir

    app.dependency_overrides.clear()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


async def _auth_headers(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    assert _active_sf is not None
    res = await register_verified_user(
        client, _active_sf, full_name="Tester", email=email, password="StrongPassword123!"
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_local_storage_blocks_path_traversal(tmp_path: Path) -> None:
    storage = LocalPrivateStorage(tmp_path / "root")
    with pytest.raises(ValueError):
        storage.read_bytes("../secret.txt")
    with pytest.raises(ValueError):
        storage.delete("..\\secret.txt")


async def test_upload_parse_download_isolate_and_delete_pdf(doc_env: Any) -> None:
    client, storage_dir = doc_env
    headers_a = await _auth_headers(client, "pdf_a@example.com")
    headers_b = await _auth_headers(client, "pdf_b@example.com")

    sample_text = (
        "Aarav Sharma\nSummary\nFinal year CS student targeting Backend Engineer roles.\n"
        "Education\nB.Tech Computer Science\nSkills\nPython, FastAPI, PostgreSQL, Docker\n"
        "Projects\nBuilt a REST API with authentication and automated pytest coverage."
    )
    pdf_bytes = _make_sample_pdf(sample_text)

    upload_res = await client.post(
        "/api/v1/documents/upload",
        headers=headers_a,
        data={"doc_type": "resume"},
        files={"file": ("../my_resume.pdf", pdf_bytes, "application/pdf")},
    )
    assert upload_res.status_code == 201, upload_res.text
    body = upload_res.json()
    doc_id = body["id"]

    assert body["parse_status"] == "parsed"
    assert body["original_filename"] == "my_resume.pdf"
    assert "storage_key" not in body
    assert "Python" in body["extracted_text"]
    assert "education" in body["extraction_metadata"]["detected_sections"]
    assert "skills" in body["extraction_metadata"]["detected_sections"]
    assert body["extraction_metadata"]["page_count"] == 1
    assert len(list(storage_dir.iterdir())) == 1

    # User B cannot view, download, or delete User A's document
    assert (await client.get(f"/api/v1/documents/{doc_id}", headers=headers_b)).status_code == 404
    assert (
        await client.get(f"/api/v1/documents/{doc_id}/download", headers=headers_b)
    ).status_code == 404
    assert (
        await client.delete(f"/api/v1/documents/{doc_id}", headers=headers_b)
    ).status_code == 404

    # Owner download returns exact bytes & nosniff header
    dl_res = await client.get(f"/api/v1/documents/{doc_id}/download", headers=headers_a)
    assert dl_res.status_code == 200
    assert dl_res.headers.get("x-content-type-options") == "nosniff"
    assert dl_res.content == pdf_bytes

    # Delete removes both DB metadata and private disk file
    del_res = await client.delete(f"/api/v1/documents/{doc_id}", headers=headers_a)
    assert del_res.status_code == 204
    assert list(storage_dir.iterdir()) == []


async def test_upload_docx_and_scanned_pdf_and_account_purge(doc_env: Any) -> None:
    client, storage_dir = doc_env
    headers = await _auth_headers(client, "docx@example.com")

    docx_res = await client.post(
        "/api/v1/documents/upload",
        headers=headers,
        data={"doc_type": "resume"},
        files={
            "file": (
                "priya.docx",
                _make_sample_docx(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert docx_res.status_code == 201, docx_res.text
    docx_body = docx_res.json()
    assert docx_body["parse_status"] == "parsed"
    assert "PostgreSQL" in docx_body["extracted_text"]
    assert "education" in docx_body["extraction_metadata"]["detected_sections"]

    # Blank/scanned PDF must be flagged honestly as failed / likely scanned
    blank_res = await client.post(
        "/api/v1/documents/upload",
        headers=headers,
        data={"doc_type": "resume"},
        files={"file": ("scan.pdf", _make_sample_pdf(None), "application/pdf")},
    )
    assert blank_res.status_code == 201
    blank_body = blank_res.json()
    assert blank_body["parse_status"] == "failed"
    assert blank_body["extraction_metadata"]["is_likely_scanned"] is True
    assert len(list(storage_dir.iterdir())) == 2

    # Deleting the account purges both DB records and private files from disk
    del_acc = await client.delete("/api/v1/auth/me", headers=headers)
    assert del_acc.status_code == 200
    assert list(storage_dir.iterdir()) == []


async def test_rejects_invalid_empty_spoofed_and_oversized_files(doc_env: Any) -> None:
    client, storage_dir = doc_env
    headers = await _auth_headers(client, "val@example.com")

    # Unsupported extension
    res_ext = await client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert res_ext.status_code == 400

    # Empty PDF
    res_empty = await client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert res_empty.status_code == 400

    # Spoofed PDF signature
    res_spoof = await client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("fake.pdf", b"not actually a pdf", "application/pdf")},
    )
    assert res_spoof.status_code == 400

    # Spoofed DOCX signature
    res_spoof_docx = await client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("fake.docx", b"PK\x03\x04not a real docx", "application/octet-stream")},
    )
    assert res_spoof_docx.status_code == 400

    # Oversized (> 1 MB configured in fixture)
    big_pdf = b"%PDF-1.4\n" + (b"0" * (1024 * 1024 + 50))
    res_big = await client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("big.pdf", big_pdf, "application/pdf")},
    )
    assert res_big.status_code == 413
    assert list(storage_dir.iterdir()) == []

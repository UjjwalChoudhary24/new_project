"""Private document storage abstraction with strict path-traversal protection.

Uses local private disk storage (never served as static files) in development.
Swap in an S3 / Cloudflare R2 backend in production without touching API routes.
"""

import uuid
from abc import ABC, abstractmethod
from pathlib import Path

from app.core.config import get_settings


class BaseStorageBackend(ABC):
    @abstractmethod
    def save_bytes(self, *, data: bytes, extension: str) -> str:
        """Persist bytes under a safe UUID key and return the storage key."""

    @abstractmethod
    def read_bytes(self, storage_key: str) -> bytes:
        """Retrieve stored bytes by key."""

    @abstractmethod
    def delete(self, storage_key: str) -> None:
        """Remove stored object if it exists (idempotent)."""


class LocalPrivateStorage(BaseStorageBackend):
    """Stores private uploads strictly inside a configured root directory."""

    def __init__(self, root_dir: str | Path) -> None:
        self.root = Path(root_dir).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _safe_path(self, storage_key: str) -> Path:
        # Reject slashes, null bytes, or traversal attempts before resolving.
        if not storage_key or "/" in storage_key or "\\" in storage_key or ".." in storage_key:
            raise ValueError("Invalid storage key.")
        candidate = (self.root / storage_key).resolve()
        if candidate.parent != self.root:
            raise ValueError("Storage path escapes configured root.")
        return candidate

    def save_bytes(self, *, data: bytes, extension: str) -> str:
        clean_ext = extension.lower().lstrip(".")
        if clean_ext not in {"pdf", "docx"}:
            raise ValueError(f"Unsupported file extension: {clean_ext}")
        storage_key = f"{uuid.uuid4().hex}.{clean_ext}"
        target = self._safe_path(storage_key)
        target.write_bytes(data)
        return storage_key

    def read_bytes(self, storage_key: str) -> bytes:
        target = self._safe_path(storage_key)
        if not target.is_file():
            raise FileNotFoundError("Stored document file is missing.")
        return target.read_bytes()

    def delete(self, storage_key: str) -> None:
        target = self._safe_path(storage_key)
        if target.is_file():
            target.unlink()


def get_storage_backend() -> BaseStorageBackend:
    settings = get_settings()
    return LocalPrivateStorage(settings.local_storage_path)

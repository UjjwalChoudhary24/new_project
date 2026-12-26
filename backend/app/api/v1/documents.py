"""Private document upload, listing, parsing metadata, download, and deletion endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_candidate
from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models.document import UploadedDocument
from app.models.user import User
from app.schemas.document import DocType, DocumentDetailResponse, DocumentSummaryResponse
from app.services.document_parser import parse_document, validate_uploaded_file
from app.services.storage_service import get_storage_backend

router = APIRouter(prefix="/documents", tags=["Documents"])


def _doc_not_found() -> AppError:
    return AppError(
        "Document not found.",
        status_code=status.HTTP_404_NOT_FOUND,
        code="document_not_found",
    )


@router.post(
    "/upload",
    response_model=DocumentDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload, validate, privately store, and parse a PDF or DOCX document",
)
async def upload_document(
    file: UploadFile = File(...),
    doc_type: DocType = Form("resume"),
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> DocumentDetailResponse:
    settings = get_settings()
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    # Read at most max_bytes + 1 so oversized payloads fail cleanly without buffering endlessly.
    raw_bytes = await file.read(max_bytes + 1)

    validated = validate_uploaded_file(
        filename=file.filename,
        data=raw_bytes,
        max_size_mb=settings.max_upload_size_mb,
    )

    storage = get_storage_backend()
    storage_key = storage.save_bytes(data=validated.data, extension=validated.extension)

    try:
        parsed = parse_document(extension=validated.extension, data=validated.data)
        document = UploadedDocument(
            user_id=current_user.id,
            doc_type=doc_type,
            original_filename=validated.original_filename,
            storage_key=storage_key,
            mime_type=validated.mime_type,
            size_bytes=validated.size_bytes,
            sha256_hash=validated.sha256_hash,
            extracted_text=parsed.extracted_text,
            extraction_metadata=parsed.metadata,
            parse_status=parsed.parse_status,
        )
        db.add(document)
        await db.commit()
        await db.refresh(document)
    except Exception:
        # Never leave orphan files on disk if database persistence fails.
        storage.delete(storage_key)
        raise

    return DocumentDetailResponse.model_validate(document)


@router.get("", response_model=list[DocumentSummaryResponse], summary="List uploaded documents")
async def list_documents(
    doc_type: DocType | None = Query(default=None),
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> list[DocumentSummaryResponse]:
    stmt = (
        select(UploadedDocument)
        .where(UploadedDocument.user_id == current_user.id)
        .order_by(UploadedDocument.created_at.desc())
    )
    if doc_type is not None:
        stmt = stmt.where(UploadedDocument.doc_type == doc_type)
    result = await db.execute(stmt)
    docs = result.scalars().all()
    return [DocumentSummaryResponse.model_validate(d) for d in docs]


@router.get(
    "/{document_id}",
    response_model=DocumentDetailResponse,
    summary="Get document metadata and extracted text",
)
async def get_document(
    document_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> DocumentDetailResponse:
    result = await db.execute(
        select(UploadedDocument).where(
            UploadedDocument.id == document_id,
            UploadedDocument.user_id == current_user.id,
        )
    )
    document = result.scalar_one_or_none()
    if document is None:
        raise _doc_not_found()
    return DocumentDetailResponse.model_validate(document)


@router.get(
    "/{document_id}/download",
    summary="Download private document (authenticated owner only)",
)
async def download_document(
    document_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    result = await db.execute(
        select(UploadedDocument).where(
            UploadedDocument.id == document_id,
            UploadedDocument.user_id == current_user.id,
        )
    )
    document = result.scalar_one_or_none()
    if document is None:
        raise _doc_not_found()

    storage = get_storage_backend()
    try:
        file_bytes = storage.read_bytes(document.storage_key)
    except FileNotFoundError as exc:
        raise _doc_not_found() from exc

    return Response(
        content=file_bytes,
        media_type=document.mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{document.original_filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete(
    "/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Permanently delete document metadata and stored file",
)
async def delete_document(
    document_id: UUID,
    current_user: User = Depends(require_candidate),
    db: AsyncSession = Depends(get_db),
) -> Response:
    result = await db.execute(
        select(UploadedDocument).where(
            UploadedDocument.id == document_id,
            UploadedDocument.user_id == current_user.id,
        )
    )
    document = result.scalar_one_or_none()
    if document is None:
        raise _doc_not_found()

    storage_key = document.storage_key
    await db.delete(document)
    await db.commit()
    get_storage_backend().delete(storage_key)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

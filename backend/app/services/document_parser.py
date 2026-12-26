"""Secure file validation and real PDF/DOCX parsing using PyMuPDF and python-docx."""

import hashlib
import io
import re
import zipfile
from dataclasses import dataclass
from pathlib import PurePath
from typing import Any

import docx
import fitz  # PyMuPDF
from fastapi import status

from app.core.exceptions import AppError

ALLOWED_EXTENSIONS: dict[str, str] = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}

PDF_MAGIC = b"%PDF-"
ZIP_MAGIC = b"PK\x03\x04"

# Common ATS resume section keywords for structural diagnostics.
SECTION_PATTERNS: dict[str, str] = {
    "summary": r"\b(summary|objective|profile|about me)\b",
    "education": r"\b(education|academic|qualification|degree)\b",
    "experience": r"\b(experience|employment|internship|work history)\b",
    "projects": r"\b(projects?|portfolio)\b",
    "skills": r"\b(skills?|technologies|tech stack|tools)\b",
    "certifications": r"\b(certifications?|certificates?|licenses?)\b",
    "achievements": r"\b(achievements?|awards?|honors?|accomplishments?)\b",
}


@dataclass(frozen=True)
class ValidatedUpload:
    original_filename: str
    extension: str
    mime_type: str
    size_bytes: int
    sha256_hash: str
    data: bytes


@dataclass(frozen=True)
class ParseResult:
    parse_status: str
    extracted_text: str | None
    metadata: dict[str, Any]


def sanitize_filename(raw_name: str | None) -> str:
    """Keep only a safe display basename (never used as disk path)."""
    basename = PurePath((raw_name or "document").replace("\\", "/")).name
    cleaned = re.sub(r"[^A-Za-z0-9._ -]+", "_", basename).strip(" .")
    return (cleaned or "document")[:255]


def validate_uploaded_file(
    *,
    filename: str | None,
    data: bytes,
    max_size_mb: int,
) -> ValidatedUpload:
    """Validate extension, byte size, empty payload, and real magic bytes."""
    safe_name = sanitize_filename(filename)
    ext = PurePath(safe_name).suffix.lower()

    if ext not in ALLOWED_EXTENSIONS:
        raise AppError(
            "Unsupported file type. Only PDF and DOCX files are accepted.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="unsupported_file_type",
        )

    size_bytes = len(data)
    if size_bytes == 0:
        raise AppError(
            "The uploaded file is empty.",
            status_code=status.HTTP_400_BAD_REQUEST,
            code="empty_file",
        )

    max_bytes = max_size_mb * 1024 * 1024
    if size_bytes > max_bytes:
        raise AppError(
            f"File exceeds the maximum allowed size of {max_size_mb} MB.",
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            code="file_too_large",
        )

    if ext == ".pdf":
        if not data.startswith(PDF_MAGIC):
            raise AppError(
                "Invalid PDF file content. File signature check failed.",
                status_code=status.HTTP_400_BAD_REQUEST,
                code="invalid_file_signature",
            )
    elif ext == ".docx":
        if not data.startswith(ZIP_MAGIC) or not _is_valid_docx_zip(data):
            raise AppError(
                "Invalid DOCX file content. Expected a valid Word document archive.",
                status_code=status.HTTP_400_BAD_REQUEST,
                code="invalid_file_signature",
            )

    sha256_hash = hashlib.sha256(data).hexdigest()
    return ValidatedUpload(
        original_filename=safe_name,
        extension=ext,
        mime_type=ALLOWED_EXTENSIONS[ext],
        size_bytes=size_bytes,
        sha256_hash=sha256_hash,
        data=data,
    )


def _is_valid_docx_zip(data: bytes) -> bool:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            names = set(archive.namelist())
            return "word/document.xml" in names and "[Content_Types].xml" in names
    except zipfile.BadZipFile:
        return False


def _detect_sections(text: str) -> list[str]:
    lowered = text.lower()
    detected = [
        section
        for section, pattern in SECTION_PATTERNS.items()
        if re.search(pattern, lowered)
    ]
    return detected


def _parse_pdf(data: bytes) -> ParseResult:
    warnings: list[str] = []
    pages_text: list[str] = []
    multi_column_pages = 0
    total_images = 0

    with fitz.open(stream=data, filetype="pdf") as pdf_doc:
        page_count = pdf_doc.page_count
        if page_count == 0:
            return ParseResult(
                parse_status="failed",
                extracted_text=None,
                metadata={"page_count": 0, "warnings": ["PDF contains no pages."]},
            )
        if page_count > 3:
            warnings.append(
                f"Document has {page_count} pages. Resumes are typically clearer in 1–2 pages."
            )

        for page in pdf_doc:
            text = page.get_text("text") or ""
            pages_text.append(text.strip())
            total_images += len(page.get_images())

            # Simple heuristic: detect side-by-side text blocks suggesting multi-column layout.
            blocks = [b for b in page.get_text("blocks") if b[6] == 0 and str(b[4]).strip()]
            mid_x = page.rect.width * 0.5
            left_blocks = sum(1 for b in blocks if b[2] < mid_x + 15)
            right_blocks = sum(1 for b in blocks if b[0] > mid_x - 15)
            if left_blocks >= 3 and right_blocks >= 3:
                multi_column_pages += 1

    full_text = "\n\n".join(part for part in pages_text if part).strip()
    word_count = len(full_text.split()) if full_text else 0

    if word_count == 0:
        warnings.append(
            "No selectable text was extracted. This PDF may be scanned or image-only — "
            "ATS parsers may not be able to read it."
        )
        return ParseResult(
            parse_status="failed",
            extracted_text=None,
            metadata={
                "parser": "pymupdf",
                "page_count": page_count,
                "word_count": 0,
                "image_count": total_images,
                "multi_column_pages": multi_column_pages,
                "detected_sections": [],
                "is_likely_scanned": True,
                "warnings": warnings,
            },
        )

    if word_count < 80:
        warnings.append("Very little text extracted; verify that the document is complete.")
    if multi_column_pages > 0:
        warnings.append(
            "Multi-column layout detected on some pages. "
            "Single-column layouts are safer for ATS readability."
        )
    if total_images > 2:
        warnings.append(
            "Multiple embedded images detected. Important text should not live in images."
        )

    return ParseResult(
        parse_status="parsed",
        extracted_text=full_text,
        metadata={
            "parser": "pymupdf",
            "page_count": page_count,
            "word_count": word_count,
            "image_count": total_images,
            "multi_column_pages": multi_column_pages,
            "detected_sections": _detect_sections(full_text),
            "is_likely_scanned": False,
            "warnings": warnings,
        },
    )


def _parse_docx(data: bytes) -> ParseResult:
    warnings: list[str] = []
    document = docx.Document(io.BytesIO(data))

    chunks: list[str] = []
    for paragraph in document.paragraphs:
        if paragraph.text.strip():
            chunks.append(paragraph.text.strip())

    table_count = len(document.tables)
    for table in document.tables:
        for row in table.rows:
            row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if row_cells:
                chunks.append(" | ".join(dict.fromkeys(row_cells)))

    full_text = "\n".join(chunks).strip()
    word_count = len(full_text.split()) if full_text else 0

    if word_count == 0:
        return ParseResult(
            parse_status="failed",
            extracted_text=None,
            metadata={
                "parser": "python-docx",
                "word_count": 0,
                "table_count": table_count,
                "detected_sections": [],
                "warnings": ["No readable text found inside the DOCX file."],
            },
        )

    if table_count > 1:
        warnings.append(
            f"Detected {table_count} tables in DOCX. Some older ATS parsers reorder table content."
        )
    if word_count < 80:
        warnings.append("Very little text extracted; verify that the document is complete.")

    return ParseResult(
        parse_status="parsed",
        extracted_text=full_text,
        metadata={
            "parser": "python-docx",
            "word_count": word_count,
            "table_count": table_count,
            "detected_sections": _detect_sections(full_text),
            "is_likely_scanned": False,
            "warnings": warnings,
        },
    )


def parse_document(*, extension: str, data: bytes) -> ParseResult:
    """Dispatch real document parsing for PDF or DOCX bytes."""
    try:
        if extension == ".pdf":
            return _parse_pdf(data)
        if extension == ".docx":
            return _parse_docx(data)
        return ParseResult(
            parse_status="failed",
            extracted_text=None,
            metadata={"warnings": [f"No parser registered for {extension}."]},
        )
    except Exception as exc:
        return ParseResult(
            parse_status="failed",
            extracted_text=None,
            metadata={"warnings": [f"Failed to parse document ({type(exc).__name__})."]},
        )

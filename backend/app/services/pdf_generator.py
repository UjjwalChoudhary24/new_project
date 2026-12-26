"""ATS-friendly HTML rendering (Jinja2 autoescaped) and PDF generation.

Uses Playwright when available (e.g. Docker / Python 3.12–3.13 production image).
Falls back cleanly to PyMuPDF `fitz.Story` text-selectable PDF generation on
environments where Playwright wheels are unavailable (such as Python 3.15).
"""

import io
from pathlib import Path
from typing import Any

import fitz  # PyMuPDF
from jinja2 import Environment, FileSystemLoader, select_autoescape

TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates" / "resumes"
ALLOWED_TEMPLATES = {"classic_ats", "modern_clean"}

_jinja_env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)


def render_resume_html(*, template_key: str, content: dict[str, Any]) -> str:
    """Render an autoescaped, single-column ATS-friendly HTML resume."""
    safe_key = template_key if template_key in ALLOWED_TEMPLATES else "classic_ats"
    template = _jinja_env.get_template(f"{safe_key}.html")
    return template.render(content=content)


def _render_pdf_with_pymupdf(html: str) -> bytes:
    """Render crisp, text-selectable A4 PDF bytes directly using PyMuPDF Story."""
    mediabox = fitz.paper_rect("a4")
    where = mediabox + (42, 42, -42, -42)
    buffer = io.BytesIO()
    writer = fitz.DocumentWriter(buffer)
    story = fitz.Story(html=html)

    more = 1
    while more:
        device = writer.begin_page(mediabox)
        more, _ = story.place(where)
        story.draw(device)
        writer.end_page()

    writer.close()
    return buffer.getvalue()


async def render_resume_pdf(*, template_key: str, content: dict[str, Any]) -> tuple[bytes, str]:
    """Generate text-selectable PDF bytes. Returns `(pdf_bytes, engine_used)`."""
    html = render_resume_html(template_key=template_key, content=content)

    # Prefer Playwright if installed (Docker / Python 3.12–3.13)
    try:
        from playwright.async_api import async_playwright  # type: ignore[import-not-found]

        async with async_playwright() as p:
            browser = await p.chromium.launch()
            page = await browser.new_page()
            await page.set_content(html, wait_until="load")
            pdf_bytes = await page.pdf(format="A4", print_background=True)
            await browser.close()
        return pdf_bytes, "playwright"
    except Exception:
        return _render_pdf_with_pymupdf(html), "pymupdf_story"

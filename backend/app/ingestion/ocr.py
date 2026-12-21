"""Optional Tesseract OCR helper for scanned image-only PDFs (offline, local-only)."""

from __future__ import annotations

import shutil
import subprocess
import tempfile
from pathlib import Path

from app.core.config import PROJECT_ROOT

WINDOWS_DEFAULT_TESSERACT = Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe")
LOCAL_TESSDATA_DIR = PROJECT_ROOT / "knowledge_base" / "tessdata"


def _find_tesseract_binary() -> str | None:
    """Locate Tesseract binary on PATH or standard Windows install folder."""
    on_path = shutil.which("tesseract")
    if on_path:
        return on_path
    if WINDOWS_DEFAULT_TESSERACT.is_file():
        return str(WINDOWS_DEFAULT_TESSERACT)
    return None


def get_tessdata_dir() -> Path | None:
    """Return project-local tessdata folder when it contains traineddata packs."""
    if LOCAL_TESSDATA_DIR.is_dir() and any(LOCAL_TESSDATA_DIR.glob("*.traineddata")):
        return LOCAL_TESSDATA_DIR
    return None


def available_ocr_languages() -> list[str]:
    """List installed OCR language codes from project-local tessdata or system dir."""
    local_dir = get_tessdata_dir()
    if local_dir:
        return sorted(p.stem for p in local_dir.glob("*.traineddata"))
    sys_dir = WINDOWS_DEFAULT_TESSERACT.parent / "tessdata"
    if sys_dir.is_dir():
        return sorted(p.stem for p in sys_dir.glob("*.traineddata") if p.stem != "osd")
    return []


def is_tesseract_available() -> bool:
    """Return True if the local Tesseract binary is installed."""
    return _find_tesseract_binary() is not None


def ocr_pdf_page_image(png_bytes: bytes, languages: str = "eng+hin+mar") -> str:
    """Run local Tesseract OCR on a PNG page render; raises RuntimeError if unavailable."""
    tesseract_bin = _find_tesseract_binary()
    if not tesseract_bin:
        raise RuntimeError(
            "Scanned PDF detected, but Tesseract OCR is not installed. "
            "Install Tesseract OCR (with eng/hin/mar traineddata) and add it to PATH."
        )

    tessdata_dir = get_tessdata_dir()
    base_args = [tesseract_bin]
    if tessdata_dir:
        base_args.extend(["--tessdata-dir", str(tessdata_dir)])

    with tempfile.TemporaryDirectory() as tmp_dir:
        img_path = Path(tmp_dir) / "page.png"
        img_path.write_bytes(png_bytes)
        cmd = [*base_args, str(img_path), "stdout", "-l", languages]
        proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", timeout=60)
        if proc.returncode != 0:
            # Retry with English only if hin/mar language packs are missing.
            if languages != "eng":
                fallback = subprocess.run(
                    [*base_args, str(img_path), "stdout", "-l", "eng"],
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    timeout=60,
                )
                if fallback.returncode == 0:
                    return fallback.stdout.strip()
            raise RuntimeError(f"Tesseract OCR failed: {proc.stderr.strip()}")
        return proc.stdout.strip()

"""Optional Tesseract OCR helper for scanned image-only PDFs (offline, local-only)."""

from __future__ import annotations

import shutil
import subprocess
import tempfile
from pathlib import Path


def is_tesseract_available() -> bool:
    """Return True if the local Tesseract binary is installed and on PATH."""
    return shutil.which("tesseract") is not None


def ocr_pdf_page_image(png_bytes: bytes, languages: str = "eng+hin+mar") -> str:
    """Run local Tesseract OCR on a PNG page render; raises RuntimeError if unavailable."""
    tesseract_bin = shutil.which("tesseract")
    if not tesseract_bin:
        raise RuntimeError(
            "Scanned PDF detected, but Tesseract OCR is not installed. "
            "Install Tesseract OCR (with eng/hin/mar traineddata) and add it to PATH."
        )

    with tempfile.TemporaryDirectory() as tmp_dir:
        img_path = Path(tmp_dir) / "page.png"
        img_path.write_bytes(png_bytes)
        cmd = [tesseract_bin, str(img_path), "stdout", "-l", languages]
        proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", timeout=60)
        if proc.returncode != 0:
            # Retry with English only if hin/mar language packs are missing.
            if languages != "eng":
                fallback = subprocess.run(
                    [tesseract_bin, str(img_path), "stdout", "-l", "eng"],
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    timeout=60,
                )
                if fallback.returncode == 0:
                    return fallback.stdout.strip()
            raise RuntimeError(f"Tesseract OCR failed: {proc.stderr.strip()}")
        return proc.stdout.strip()

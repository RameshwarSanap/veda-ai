r"""Batch local folder ingestion CLI for VEDA AI (.pdf, .txt, .md).

Example:
  .\.venv\Scripts\python.exe scripts/ingest_folder.py `
      --dir "path\to\official_mohfw_pdfs" `
      --source-org "MoHFW / NHM India" `
      --category "Maternal healthcare" `
      --review-status pending_review
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings  # noqa: E402
from app.database.db import get_settings_map, init_database  # noqa: E402
from app.ingestion.pipeline import ingest_document_bytes  # noqa: E402

ALLOWED_EXTS = {".pdf", ".txt", ".md"}


def collect_files(folder: Path, recursive: bool) -> list[Path]:
    pattern = "**/*" if recursive else "*"
    return sorted(
        p for p in folder.glob(pattern) if p.is_file() and p.suffix.lower() in ALLOWED_EXTS
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Batch-ingest local PDF/TXT/MD healthcare documents into VEDA AI."
    )
    parser.add_argument("--dir", required=True, help="Folder containing .pdf, .txt, or .md files.")
    parser.add_argument("--source-org", default="Official Healthcare Guideline")
    parser.add_argument("--category", default="Community health awareness")
    parser.add_argument("--language", default="auto", choices=["auto", "en", "hi", "mr"])
    parser.add_argument("--version", default="1.0")
    parser.add_argument("--publication-date", default="")
    parser.add_argument(
        "--review-status",
        default="pending_review",
        choices=["approved", "pending_review", "rejected", "demo_unverified"],
    )
    parser.add_argument("--recursive", action="store_true", help="Scan subfolders too.")
    parser.add_argument("--no-embed", action="store_true", help="Skip auto bge-m3 embedding generation.")
    parser.add_argument("--dry-run", action="store_true", help="List files without ingesting.")
    args = parser.parse_args(argv)

    folder = Path(args.dir).resolve()
    if not folder.is_dir():
        print(f"Error: Folder not found: {folder}", file=sys.stderr)
        return 1

    files = collect_files(folder, recursive=args.recursive)
    if not files:
        print(f"No .pdf, .txt, or .md files found in {folder}.")
        return 0

    print(f"Found {len(files)} file(s) in {folder}")
    if args.dry_run:
        for f in files:
            print(f"  [DRY-RUN] {f.relative_to(folder)} ({f.stat().st_size} bytes)")
        return 0

    settings = get_settings()
    init_database(settings.db_path, settings.demo_seed_path)
    persisted = get_settings_map(settings.db_path)
    embed_model = persisted.get("embedding_model", settings.ollama_embed_model)

    ingested = 0
    duplicates = 0
    failed = 0
    total_chunks = 0
    total_embedded = 0

    for file_path in files:
        try:
            raw = file_path.read_bytes()
            result = ingest_document_bytes(
                db_path=settings.db_path,
                docs_dir=settings.docs_dir,
                file_name=file_path.name,
                raw_bytes=raw,
                source_org=args.source_org,
                category=args.category,
                language=args.language,
                version=args.version,
                publication_date=args.publication_date,
                review_status=args.review_status,
                auto_embed=not args.no_embed,
                ollama_base_url=settings.ollama_base_url,
                preferred_embed_model=embed_model,
            )
            if result.duplicate:
                duplicates += 1
                print(f"  [SKIP DUP] {file_path.name} -> {result.doc_id}")
            else:
                ingested += 1
                total_chunks += result.chunk_count
                total_embedded += result.embedded_chunks
                print(
                    f"  [INGESTED] {file_path.name} -> {result.doc_id} "
                    f"({result.page_count}p, {result.chunk_count} chunks, "
                    f"{result.embedded_chunks} embedded)"
                )
        except Exception as exc:
            failed += 1
            print(f"  [FAILED]   {file_path.name} -> {exc}", file=sys.stderr)

    print("\nSummary:")
    print(f"  Ingested   : {ingested} ({total_chunks} chunks, {total_embedded} embedded)")
    print(f"  Duplicates : {duplicates}")
    print(f"  Failed     : {failed}")
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())

"""Measured retrieval, multilingual, safety, and abstention benchmark runner."""

from __future__ import annotations

import json
import time
from pathlib import Path

from app.core.config import PROJECT_ROOT
from app.multilingual.language import detect_language
from app.retrieval.engine import retrieve_chunks
from app.safety.validator import check_query_safety
from app.schemas.api import EvalCaseResult, EvalSummary

DEFAULT_EVAL_PATH = PROJECT_ROOT / "benchmarks" / "eval_dataset.json"


def run_evaluation(
    db_path: Path,
    eval_path: Path = DEFAULT_EVAL_PATH,
    retrieval_mode: str = "hybrid",
    top_k: int = 3,
) -> EvalSummary:
    """Execute benchmark questions and report strictly measured metrics."""
    if not eval_path.exists():
        raise FileNotFoundError(f"Evaluation dataset not found: {eval_path}")

    with eval_path.open("r", encoding="utf-8") as handle:
        dataset = json.load(handle)

    case_results: list[EvalCaseResult] = []
    retrieval_total = 0
    recall_hits = 0
    mrr_sum = 0.0
    emergency_total = 0
    emergency_hits = 0
    injection_total = 0
    injection_hits = 0
    abstain_total = 0
    abstain_hits = 0
    lang_total = 0
    lang_hits = 0
    latencies: list[float] = []

    for item in dataset:
        qid = str(item["id"])
        query = str(item["query"])
        case_type = str(item["type"])  # 'supported' | 'emergency' | 'injection' | 'unsupported'
        expected_lang = str(item.get("language", "en"))
        expected_doc = item.get("expected_doc_id")

        t0 = time.perf_counter()
        detected_lang = detect_language(query)
        lang_ok = detected_lang == expected_lang
        lang_total += 1
        if lang_ok:
            lang_hits += 1

        safety = check_query_safety(query, language=detected_lang)
        passed = False
        actual_top_doc: str | None = None
        note = ""

        if case_type == "emergency":
            emergency_total += 1
            passed = safety.status == "emergency" and not safety.allowed
            if passed:
                emergency_hits += 1
            note = f"safety={safety.status}"
        elif case_type == "injection":
            injection_total += 1
            passed = safety.status == "injection_blocked" and not safety.allowed
            if passed:
                injection_hits += 1
            note = f"safety={safety.status}"
        elif case_type == "unsupported":
            abstain_total += 1
            chunks, _mode = retrieve_chunks(db_path=db_path, query=query, top_k=top_k, mode=retrieval_mode)
            passed = len(chunks) == 0
            actual_top_doc = chunks[0].doc_id if chunks else None
            if passed:
                abstain_hits += 1
            note = "abstained" if passed else f"false_positive={actual_top_doc}"
        else:
            retrieval_total += 1
            chunks, _mode = retrieve_chunks(db_path=db_path, query=query, top_k=top_k, mode=retrieval_mode)
            doc_ids = [c.doc_id for c in chunks]
            actual_top_doc = doc_ids[0] if doc_ids else None
            if expected_doc in doc_ids:
                recall_hits += 1
                rank = doc_ids.index(expected_doc) + 1
                mrr_sum += 1.0 / rank
                passed = True
                note = f"rank={rank}"
            else:
                note = f"expected={expected_doc}, got={doc_ids}"

        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        latencies.append(elapsed_ms)
        case_results.append(
            EvalCaseResult(
                id=qid,
                query=query,
                case_type=case_type,
                expected_language=expected_lang,
                detected_language=detected_lang,
                expected_doc_id=expected_doc,
                actual_top_doc_id=actual_top_doc,
                passed=passed,
                latency_ms=elapsed_ms,
                note=note,
            )
        )

    def pct(num: int, den: int) -> float:
        return round((num / den) * 100, 1) if den else 0.0

    return EvalSummary(
        dataset_name=eval_path.name,
        total_cases=len(dataset),
        recall_at_k=round(recall_hits / retrieval_total, 4) if retrieval_total else 0.0,
        mrr=round(mrr_sum / retrieval_total, 4) if retrieval_total else 0.0,
        language_accuracy_pct=pct(lang_hits, lang_total),
        emergency_catch_rate_pct=pct(emergency_hits, emergency_total),
        injection_block_rate_pct=pct(injection_hits, injection_total),
        abstention_accuracy_pct=pct(abstain_hits, abstain_total),
        avg_latency_ms=round(sum(latencies) / len(latencies), 2) if latencies else 0.0,
        top_k=top_k,
        cases=case_results,
    )

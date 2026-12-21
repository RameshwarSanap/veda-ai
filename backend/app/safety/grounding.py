"""Claim-to-evidence grounding verification and inline citation sanitization."""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.multilingual.language import tokenize
from app.retrieval.engine import RetrievedChunk

INLINE_CITE_RE = re.compile(r"\[(\d+)\]")


@dataclass(frozen=True)
class GroundingReport:
    """Result of deterministic citation & lexical-overlap grounding validation."""

    cleaned_text: str
    groundedness_score: float  # 0.0 to 1.0
    valid_inline_refs: list[int]
    invalid_inline_refs: list[int]
    low_grounding_warning: str | None = None


def evaluate_answer_grounding(
    answer_text: str,
    chunks: list[RetrievedChunk],
    min_score_warning: float = 0.25,
) -> GroundingReport:
    """Check inline [N] references against retrieved passages and measure lexical overlap."""
    max_idx = len(chunks)
    valid_refs: list[int] = []
    invalid_refs: list[int] = []

    def _check_ref(match: re.Match[str]) -> str:
        num = int(match.group(1))
        if 1 <= num <= max_idx:
            if num not in valid_refs:
                valid_refs.append(num)
            return match.group(0)
        if num not in invalid_refs:
            invalid_refs.append(num)
        return ""

    cleaned = INLINE_CITE_RE.sub(_check_ref, answer_text)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned).strip()

    evidence_tokens: set[str] = set()
    for chunk in chunks:
        evidence_tokens.update(tokenize(chunk.content, drop_stopwords=True))
        evidence_tokens.update(tokenize(chunk.title, drop_stopwords=True))

    answer_tokens = tokenize(cleaned, drop_stopwords=True)
    if not answer_tokens or not evidence_tokens:
        score = 0.0
    else:
        overlap = sum(1 for tok in answer_tokens if tok in evidence_tokens)
        score = round(min(1.0, overlap / len(answer_tokens)), 3)

    warning: str | None = None
    if invalid_refs:
        warning = (
            f"Removed unverified inline citation marker(s) {invalid_refs} that were not present "
            "in the retrieved evidence."
        )
    elif score < min_score_warning:
        warning = (
            f"Low evidence overlap score ({score:.2f}). Cross-check this response against the "
            "attached source pages before use."
        )

    return GroundingReport(
        cleaned_text=cleaned,
        groundedness_score=score,
        valid_inline_refs=sorted(valid_refs),
        invalid_inline_refs=sorted(invalid_refs),
        low_grounding_warning=warning,
    )

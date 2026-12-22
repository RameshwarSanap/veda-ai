"""Claim-to-evidence grounding verification and inline citation sanitization."""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.multilingual.language import DEVANAGARI_RE, LATIN_RE, tokenize
from app.retrieval.engine import RetrievedChunk

INLINE_CITE_RE = re.compile(r"\[(\d+)\]")


@dataclass(frozen=True)
class GroundingReport:
    """Result of deterministic citation & lexical-overlap grounding validation."""

    cleaned_text: str
    groundedness_score: float | None  # None when cross-lingual lexical overlap isn't meaningful
    valid_inline_refs: list[int]
    invalid_inline_refs: list[int]
    cross_lingual: bool = False
    low_grounding_warning: str | None = None


def _dominant_script(text: str) -> str:
    dev = len(DEVANAGARI_RE.findall(text))
    lat = len(LATIN_RE.findall(text))
    if dev > lat:
        return "devanagari"
    if lat > dev:
        return "latin"
    return "mixed"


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
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    cleaned = re.sub(r"(\[\d+\])\s+([.,;:!?])", r"\1\2", cleaned).strip()

    joined_evidence = " ".join(chunk.content for chunk in chunks)
    cross_lingual = (
        _dominant_script(cleaned) != _dominant_script(joined_evidence)
        and _dominant_script(cleaned) in ("devanagari", "latin")
        and _dominant_script(joined_evidence) in ("devanagari", "latin")
    )

    if cross_lingual:
        # Cross-lingual lexical token overlap under-scores accurate translated answers;
        # keep strict inline [N] verification and return score=None instead of a false warning.
        warning = (
            f"Removed unverified inline citation marker(s) {invalid_refs} that were not present "
            "in the retrieved evidence."
            if invalid_refs
            else None
        )
        return GroundingReport(
            cleaned_text=cleaned,
            groundedness_score=None,
            valid_inline_refs=sorted(valid_refs),
            invalid_inline_refs=sorted(invalid_refs),
            cross_lingual=True,
            low_grounding_warning=warning,
        )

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

    warning = None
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
        cross_lingual=False,
        low_grounding_warning=warning,
    )

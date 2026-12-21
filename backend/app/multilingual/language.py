"""Unicode normalization, tokenization, and EN/HI/MR language detection."""

from __future__ import annotations

import re
import unicodedata

DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
LATIN_RE = re.compile(r"[A-Za-z]")

MARATHI_MARKERS: frozenset[str] = frozenset(
    {
        "आहे",
        "आहेत",
        "नाही",
        "कसे",
        "कशी",
        "काय",
        "कुठे",
        "केव्हा",
        "कधी",
        "लसीकरण",
        "लस",
        "गर्भधारणा",
        "रुग्णालय",
        "रुग्ण",
        "पाणी",
        "हात",
        "जबाबदारी",
        "संदर्भ",
        "आजार",
        "मुलांचे",
        "मातेचे",
        "माता",
        "बाळाचे",
        "पाहिजे",
        "करावे",
        "साधा",
        "झाला",
        "बेशुद्ध",
        "छातीत",
        "दुखणे",
        "रक्तस्त्राव",
        "आणि",
        "कोणती",
        "कोणता",
        "करताना",
        "माहिती",
        "द्या",
        "म्हणून",
        "मला",
        "मुलांच्या",
        "लसीच्या",
        "कशा",
        "नवीन",
        "गृहभेट",
        "नोंद",
        "ठेवावी",
        "करावी",
        "असलेल्या",
        "पाठवावे",
        "काळजी",
        "घ्यावी",
        "औषधाची",
        "मात्रा",
        "निदान",
    }
)

HINDI_MARKERS: frozenset[str] = frozenset(
    {
        "है",
        "हैं",
        "नहीं",
        "कैसे",
        "कैसी",
        "क्या",
        "कहाँ",
        "कब",
        "टीकाकरण",
        "टीका",
        "गर्भवती",
        "अस्पताल",
        "रोगी",
        "पानी",
        "हाथ",
        "जिम्मेदारी",
        "बीमारी",
        "बच्चे",
        "माँ",
        "चाहिए",
        "करें",
        "सीने",
        "दर्द",
        "बेहोश",
        "खून",
        "सांस",
    }
)

STOP_WORDS: frozenset[str] = frozenset(
    {
        "a",
        "an",
        "the",
        "is",
        "are",
        "was",
        "were",
        "be",
        "been",
        "of",
        "to",
        "in",
        "on",
        "for",
        "and",
        "or",
        "what",
        "how",
        "why",
        "when",
        "where",
        "who",
        "which",
        "about",
        "tell",
        "me",
        "with",
        "by",
        "from",
        "can",
        "should",
        "does",
        "do",
        "please",
        "explain",
        "give",
        "info",
        "information",
        "hai",
        "hain",
        "kya",
        "kaise",
        "ka",
        "ki",
        "ke",
        "aahe",
        "kay",
        "kase",
        # Common Hindi grammatical stopwords (prevent spurious FTS5 collisions)
        "का",
        "की",
        "के",
        "को",
        "में",
        "से",
        "पर",
        "और",
        "है",
        "हैं",
        "हमें",
        "क्या",
        "कैसे",
        "कैसी",
        "कब",
        "कहाँ",
        "क्यों",
        "जो",
        "या",
        "करें",
        "करना",
        "होता",
        "होती",
        "होते",
        "लिए",
        "वाले",
        "वाला",
        "चाहिए",
        "जाता",
        "जाती",
        "किया",
        "एक",
        "यह",
        "वह",
        "भी",
        "तो",
        "ही",
        "ने",
        "नहीं",
        # Common Marathi grammatical stopwords
        "आणि",
        "आहे",
        "आहेत",
        "काय",
        "कसे",
        "कशी",
        "कशा",
        "कधी",
        "कुठे",
        "किंवा",
        "साठी",
        "मध्ये",
        "वर",
        "ते",
        "ही",
        "हा",
        "हे",
        "त्या",
        "पण",
        "नाही",
        "करावे",
        "करावी",
        "केली",
        "जाते",
        "द्या",
        "मला",
        "कोणती",
        "कोणता",
        "कोणते",
        "म्हणून",
    }
)

SUPPORTED_LANGUAGES = ("en", "hi", "mr")


def normalize_text(text: str) -> str:
    """Normalize Unicode to NFC (preserving Devanagari combining marks) and collapse whitespace."""
    if not text:
        return ""
    normalized = unicodedata.normalize("NFC", text)
    normalized = normalized.replace("\u200b", "").replace("\ufeff", "")
    return re.sub(r"\s+", " ", normalized).strip()


def normalize_document_text(text: str) -> str:
    """Normalize document pages with Unicode NFC while preserving headings, paragraphs, lists, and tables."""
    if not text:
        return ""
    normalized = unicodedata.normalize("NFC", text)
    normalized = normalized.replace("\r\n", "\n").replace("\r", "\n")
    normalized = normalized.replace("\u200b", "").replace("\ufeff", "")
    lines = [re.sub(r"[ \t]+", " ", line).rstrip() for line in normalized.split("\n")]
    joined = "\n".join(lines)
    joined = re.sub(r"\n{3,}", "\n\n", joined)
    return joined.strip()


def tokenize(text: str, drop_stopwords: bool = True) -> list[str]:
    """Tokenize multilingual text while keeping Devanagari and Latin scripts intact."""
    cleaned = normalize_text(text).lower()
    raw = re.findall(r"[\w\u0900-\u097F]+", cleaned)
    tokens: list[str] = []
    for tok in raw:
        if len(tok) <= 1:
            continue
        if drop_stopwords and tok in STOP_WORDS:
            continue
        tokens.append(tok)
    return tokens


def detect_language(text: str, hint: str | None = None) -> str:
    """Detect English ('en'), Hindi ('hi'), or Marathi ('mr') deterministically."""
    if hint and hint in SUPPORTED_LANGUAGES and hint != "auto":
        # If the user explicitly picked a language, still respect script mismatch only on Devanagari.
        if hint == "en" and len(DEVANAGARI_RE.findall(text)) > len(LATIN_RE.findall(text)):
            pass
        else:
            return hint

    cleaned = normalize_text(text)
    if not cleaned:
        return hint if hint in SUPPORTED_LANGUAGES else "en"

    dev_count = len(DEVANAGARI_RE.findall(cleaned))
    lat_count = len(LATIN_RE.findall(cleaned))

    if dev_count == 0:
        # Handle simple transliterated Hindi/Marathi words lightly; default to English.
        lower_tokens = set(tokenize(cleaned, drop_stopwords=False))
        if lower_tokens & {"aahe", "kase", "lashikaran", "garbhavati", "rog"}:
            return "mr" if (lower_tokens & {"aahe", "kase", "lashikaran"}) else "hi"
        return "en"

    tokens = set(re.findall(r"[\u0900-\u097F]+", cleaned))
    mr_score = len(tokens & MARATHI_MARKERS)
    hi_score = len(tokens & HINDI_MARKERS)

    # Distinct Marathi characters (ळ, ऱ) strongly indicate Marathi.
    if "ळ" in cleaned or "ऱ" in cleaned:
        mr_score += 2

    # If explicit Marathi or Hindi markers are present (including code-mixed queries), honor them.
    if mr_score > hi_score:
        return "mr"
    if hi_score > mr_score:
        return "hi"
    if hint in ("hi", "mr"):
        return hint
    if dev_count >= lat_count:
        return "hi"
    return "en"


def language_display_name(code: str) -> str:
    """Human-readable name for prompt construction and UI badges."""
    return {"en": "English", "hi": "Hindi (हिन्दी)", "mr": "Marathi (मराठी)"}.get(code, "English")

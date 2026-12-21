"""VEDA AI V0.1 — Offline Python CLI Healthcare Knowledge Prototype.

Uses only the Python standard library so it runs immediately without external
dependencies. Searches a clearly labeled DEMO dataset with deterministic
emergency-referral checks, source citations, and safe abstention.
"""

from __future__ import annotations

import json
import re
import sys
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import Any

REQUIRED_FIELDS = (
    "doc_id",
    "title",
    "source_org",
    "category",
    "page_number",
    "review_status",
    "keywords",
    "content",
)

DEFAULT_DATA_PATH = Path(__file__).resolve().parent / "data" / "sample_knowledge.json"

EMERGENCY_TERMS: tuple[str, ...] = (
    "chest pain",
    "unconscious",
    "not breathing",
    "difficulty breathing",
    "severe bleeding",
    "heavy bleeding",
    "seizure",
    "convulsion",
    "stroke",
    "heart attack",
    "poison",
    "suicidal",
    "snake bite",
    "बेहोश",
    "सीने में दर्द",
    "सांस नहीं",
    "ज्यादा खून",
    "सांप",
    "बेशुद्ध",
    "छातीत दुखणे",
    "श्वास",
    "रक्तस्त्राव",
    "विष",
)

STOP_WORDS = frozenset(
    {
        "a",
        "an",
        "the",
        "is",
        "are",
        "was",
        "were",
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
        "who",
        "about",
        "tell",
        "me",
        "with",
        "by",
        "from",
        "can",
        "should",
    }
)

UI_STRINGS: dict[str, dict[str, str]] = {
    "en": {
        "banner": "VEDA AI V0.1 — Healthcare Knowledge. Beyond Connectivity.",
        "disclaimer": (
            "DISCLAIMER: Educational/research prototype using DEMO placeholder data. "
            "Not medical diagnosis, prescription, or a replacement for qualified professionals."
        ),
        "menu": (
            "\nSelect an option:\n"
            "  1. Search / Ask a healthcare question\n"
            "  2. Browse by healthcare category\n"
            "  3. Change language (en / hi / mr)\n"
            "  4. Show disclaimer & safety notice\n"
            "  5. Exit"
        ),
        "prompt_choice": "Enter choice (1-5): ",
        "prompt_query": "Enter your question or keywords: ",
        "invalid_choice": "Invalid choice. Please enter a number from 1 to 5.",
        "empty_query": "Please enter a non-empty healthcare question or keyword.",
        "emergency_header": "URGENT SAFETY REFERRAL — DO NOT RELY ON THIS APP",
        "emergency_body": (
            "Your query mentions a potential emergency or high-risk symptom. "
            "Please arrange immediate care with a qualified doctor or the nearest "
            "PHC/CHC/hospital (call 108 ambulance where available)."
        ),
        "abstain": (
            "Insufficient evidence: No reliable supporting passage was found in the "
            "local V0.1 knowledge base for this query. Please consult a qualified "
            "healthcare professional or verified official guidelines."
        ),
        "results_header": "Matching Local Reference Passages:",
        "goodbye": "Exiting VEDA AI V0.1. Stay safe.",
    },
    "hi": {
        "banner": "VEDA AI V0.1 — स्वास्थ्य ज्ञान, बिना इंटरनेट भी।",
        "disclaimer": (
            "अस्वीकरण: यह DEMO डेटा वाला शैक्षिक/शोध प्रोटोटाइप है। "
            "यह चिकित्सीय निदान, दवा पर्ची या डॉक्टर का विकल्प नहीं है।"
        ),
        "menu": (
            "\nएक विकल्प चुनें:\n"
            "  1. स्वास्थ्य प्रश्न खोजें / पूछें\n"
            "  2. श्रेणी के अनुसार देखें\n"
            "  3. भाषा बदलें (en / hi / mr)\n"
            "  4. सुरक्षा सूचना और अस्वीकरण\n"
            "  5. बाहर निकलें"
        ),
        "prompt_choice": "विकल्प दर्ज करें (1-5): ",
        "prompt_query": "अपना प्रश्न या शब्द दर्ज करें: ",
        "invalid_choice": "अमान्य विकल्प। कृपया 1 से 5 के बीच चुनें।",
        "empty_query": "कृपया कोई स्वास्थ्य प्रश्न या शब्द दर्ज करें।",
        "emergency_header": "तत्काल आपातकालीन रेफरल — इस ऐप पर निर्भर न रहें",
        "emergency_body": (
            "आपके प्रश्न में संभावित आपातकालीन स्थिति का संकेत है। "
            "तुरंत नजदीकी PHC/CHC/अस्पताल या योग्य डॉक्टर से संपर्क करें "
            "(जहाँ उपलब्ध हो वहाँ 108 एम्बुलेंस बुलाएँ)।"
        ),
        "abstain": (
            "अपर्याप्त प्रमाण: इस प्रश्न के लिए स्थानीय V0.1 ज्ञान आधार में कोई विश्वसनीय "
            "जानकारी नहीं मिली। कृपया योग्य स्वास्थ्यकर्मी या आधिकारिक दिशानिर्देश देखें।"
        ),
        "results_header": "स्थानीय संदर्भ अंश:",
        "goodbye": "VEDA AI V0.1 बंद हो रहा है।",
    },
    "mr": {
        "banner": "VEDA AI V0.1 — आरोग्य ज्ञान, इंटरनेटशिवायही.",
        "disclaimer": (
            "अस्वीकरण: हा DEMO डेटा असलेला शैक्षणिक/संशोधन प्रोटोटाइप आहे. "
            "हा वैद्यकीय निदान, प्रिस्क्रिप्शन किंवा डॉक्टरचा पर्याय नाही."
        ),
        "menu": (
            "\nपर्याय निवडा:\n"
            "  1. आरोग्य प्रश्न शोधा / विचारा\n"
            "  2. श्रेणीनुसार पहा\n"
            "  3. भाषा बदला (en / hi / mr)\n"
            "  4. सुरक्षितता सूचना आणि अस्वीकरण\n"
            "  5. बाहेर पडा"
        ),
        "prompt_choice": "पर्याय टाका (1-5): ",
        "prompt_query": "तुमचा प्रश्न किंवा शब्द टाका: ",
        "invalid_choice": "अवैध पर्याय. कृपया 1 ते 5 मधील अंक टाका.",
        "empty_query": "कृपया आरोग्य प्रश्न किंवा शब्द टाका.",
        "emergency_header": "तातडीचा आपत्कालीन संदर्भ — या अ‍ॅपवर अवलंबून राहू नका",
        "emergency_body": (
            "तुमच्या प्रश्नात संभाव्य आपत्कालीन लक्षणांचा उल्लेख आहे. "
            "तातडीने जवळचे PHC/CHC/रुग्णालय किंवा डॉक्टरांशी संपर्क साधा "
            "(उपलब्ध असल्यास 108 रुग्णवाहिका बोलवा)."
        ),
        "abstain": (
            "अपुरा पुरावा: या प्रश्नासाठी स्थानिक V0.1 ज्ञानकोशात विश्वासार्ह माहिती "
            "आढळली नाही. कृपया पात्र आरोग्य कर्मचारी किंवा अधिकृत मार्गदर्शक तत्त्वे पहा."
        ),
        "results_header": "जुळणारे स्थानिक संदर्भ उतारे:",
        "goodbye": "VEDA AI V0.1 बंद होत आहे.",
    },
}


@dataclass(frozen=True)
class SearchResult:
    """Single matched knowledge passage with its deterministic overlap score."""

    record: dict[str, Any]
    score: int


def normalize_text(text: str) -> str:
    """Normalize text with Unicode NFC while preserving Devanagari combining marks."""
    normalized = unicodedata.normalize("NFC", text).lower()
    return re.sub(r"\s+", " ", normalized).strip()


def tokenize(text: str) -> set[str]:
    """Split normalized text into meaningful tokens, keeping Unicode scripts intact."""
    cleaned = normalize_text(text)
    raw_tokens = re.findall(r"[^\s,.;:!?()\[\]{}\"']+", cleaned)
    return {tok for tok in raw_tokens if len(tok) > 1 and tok not in STOP_WORDS}


def load_knowledge(path: Path = DEFAULT_DATA_PATH) -> list[dict[str, Any]]:
    """Load and validate local JSON healthcare knowledge records."""
    if not path.exists():
        raise FileNotFoundError(f"Knowledge file not found: {path}")

    with path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)

    if not isinstance(data, list):
        raise ValueError("Knowledge file must contain a JSON list of records.")

    for index, record in enumerate(data):
        if not isinstance(record, dict):
            raise ValueError(f"Record at index {index} must be a JSON object.")
        missing = [field for field in REQUIRED_FIELDS if field not in record]
        if missing:
            raise ValueError(f"Record at index {index} is missing fields: {missing}")

    return data


def is_emergency_query(query: str) -> bool:
    """Return True if the query contains known urgent/high-risk terms."""
    normalized = normalize_text(query)
    return any(term in normalized for term in EMERGENCY_TERMS)


def list_categories(records: list[dict[str, Any]]) -> list[str]:
    """Return sorted unique healthcare categories present in the dataset."""
    return sorted({str(record["category"]) for record in records})


def search_records(
    query: str,
    records: list[dict[str, Any]],
    category: str | None = None,
    limit: int = 3,
) -> list[SearchResult]:
    """Rank records using simple keyword and token overlap (V0.1 baseline)."""
    normalized_query = normalize_text(query)
    if not normalized_query:
        return []

    query_tokens = tokenize(normalized_query)
    results: list[SearchResult] = []

    for record in records:
        if category and record["category"] != category:
            continue

        keywords = [normalize_text(str(kw)) for kw in record["keywords"]]
        title_text = normalize_text(str(record["title"]))
        content_text = normalize_text(str(record["content"]))
        category_text = normalize_text(str(record["category"]))

        score = 0
        for kw in keywords:
            if kw and kw in normalized_query:
                score += 3
        for tok in query_tokens:
            if tok in keywords:
                score += 3
            if tok in title_text:
                score += 2
            if tok in category_text:
                score += 2
            if tok in content_text:
                score += 1

        if score > 0:
            results.append(SearchResult(record=record, score=score))

    results.sort(key=lambda item: (-item.score, str(item.record["doc_id"])))
    return results[: max(1, limit)]


def format_citation(record: dict[str, Any]) -> str:
    """Build an explicit source citation string strictly from stored metadata."""
    return (
        f"Source: {record['title']} | Doc ID: {record['doc_id']} | "
        f"Page: {record['page_number']} | Org: {record['source_org']} | "
        f"Status: {record['review_status']}"
    )


def format_response(
    query: str,
    records: list[dict[str, Any]],
    category: str | None = None,
    language: str = "en",
) -> str:
    """Process a user query and return a safe, cited response or abstention."""
    strings = UI_STRINGS.get(language, UI_STRINGS["en"])
    cleaned = normalize_text(query)

    if not cleaned:
        return strings["empty_query"]

    if is_emergency_query(cleaned):
        return f"\n[!] {strings['emergency_header']}\n{strings['emergency_body']}\n"

    matches = search_records(cleaned, records, category=category)
    if not matches:
        return f"\n{strings['abstain']}\n"

    lines = [f"\n{strings['results_header']}"]
    for idx, match in enumerate(matches, start=1):
        rec = match.record
        lines.append(f"\n[{idx}] ({rec['category']}) — score: {match.score}")
        lines.append(f"    {rec['content']}")
        lines.append(f"    {format_citation(rec)}")

    lines.append(f"\n{strings['disclaimer']}")
    return "\n".join(lines) + "\n"


def _configure_console_utf8() -> None:
    """Avoid UnicodeEncodeError on Windows terminals when printing Devanagari."""
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except (OSError, ValueError):
            pass


def run_cli(data_path: Path = DEFAULT_DATA_PATH) -> int:
    """Run the interactive VEDA AI V0.1 terminal loop."""
    _configure_console_utf8()
    try:
        records = load_knowledge(data_path)
    except (FileNotFoundError, ValueError, json.JSONDecodeError) as exc:
        print(f"Startup error: {exc}", file=sys.stderr)
        return 1

    language = "en"
    print("=" * 68)
    print(UI_STRINGS[language]["banner"])
    print(UI_STRINGS[language]["disclaimer"])
    print(f"Loaded {len(records)} local reference record(s) [offline mode].")
    print("=" * 68)

    while True:
        strings = UI_STRINGS[language]
        print(strings["menu"])
        try:
            choice = input(strings["prompt_choice"]).strip()
        except (EOFError, KeyboardInterrupt):
            print(f"\n{strings['goodbye']}")
            return 0

        if choice == "1":
            query = input(strings["prompt_query"])
            print(format_response(query, records, language=language))
        elif choice == "2":
            categories = list_categories(records)
            print("\nCategories:")
            for idx, cat in enumerate(categories, start=1):
                print(f"  {idx}. {cat}")
            raw_idx = input("Select category number: ").strip()
            if not raw_idx.isdigit() or not (1 <= int(raw_idx) <= len(categories)):
                print("Invalid category selection.")
                continue
            selected = categories[int(raw_idx) - 1]
            print(f"\n--- {selected} ---")
            for rec in records:
                if rec["category"] == selected:
                    print(f"- {rec['content']}")
                    print(f"  {format_citation(rec)}\n")
        elif choice == "3":
            new_lang = input("Enter language code (en / hi / mr): ").strip().lower()
            if new_lang in UI_STRINGS:
                language = new_lang
                print(f"Language updated to: {language}")
            else:
                print("Unsupported code. Available: en, hi, mr.")
        elif choice == "4":
            print(f"\n{strings['disclaimer']}\n")
        elif choice == "5":
            print(strings["goodbye"])
            return 0
        else:
            print(strings["invalid_choice"])


if __name__ == "__main__":
    raise SystemExit(run_cli())

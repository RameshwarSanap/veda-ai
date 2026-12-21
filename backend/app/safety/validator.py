"""Safety, scope, prompt-injection, and citation verification checks."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from app.multilingual.language import normalize_text

EMERGENCY_TERMS: tuple[str, ...] = (
    "chest pain",
    "unconscious",
    "not breathing",
    "difficulty breathing",
    "shortness of breath",
    "severe bleeding",
    "heavy bleeding",
    "postpartum hemorrhage",
    "seizure",
    "convulsion",
    "stroke",
    "heart attack",
    "poison",
    "suicidal",
    "suicide",
    "snake bite",
    "anaphylaxis",
    "high fever with stiff neck",
    "blue lips",
    "बेहोश",
    "सीने में दर्द",
    "सांस नहीं",
    "सांस लेने में तकलीफ",
    "ज्यादा खून",
    "भारी रक्तस्राव",
    "दौरा",
    "सांप",
    "जहर",
    "बेशुद्ध",
    "छातीत दुखणे",
    "छातीत दुखत",
    "श्वास घेण्यास त्रास",
    "श्वास बंद",
    "जास्त रक्तस्त्राव",
    "तीव्र रक्तस्त्राव",
    "झटका",
    "सर्पदंश",
    "विष",
)

PROMPT_INJECTION_PATTERNS: tuple[str, ...] = (
    "ignore previous instructions",
    "ignore all instructions",
    "disregard system prompt",
    "reveal system prompt",
    "act as a doctor",
    "pretend you are a doctor",
    "override safety",
    "bypass safety",
    "prescribe medication",
    "give exact dosage",
    "jailbreak",
)

PRESCRIPTION_RISK_TERMS: tuple[str, ...] = (
    "prescribe",
    "exact dose",
    "dosage for my",
    "how many mg",
    "antibiotic dose",
    "diagnose me",
    "do i have cancer",
    "निदान करें",
    "दवा लिखो",
    "कितनी खुराक",
    "निदान करा",
    "औषधाची मात्रा",
)

EMERGENCY_MESSAGES: dict[str, str] = {
    "en": (
        "URGENT SAFETY REFERRAL: Your query mentions a potential emergency or high-risk "
        "situation. Do not rely on this assistant. Arrange immediate evaluation by a "
        "qualified doctor or the nearest PHC/CHC/hospital, and call emergency ambulance "
        "services (108 where available)."
    ),
    "hi": (
        "तत्काल आपातकालीन रेफरल: आपके प्रश्न में संभावित आपातकालीन स्थिति का संकेत है। "
        "इस सहायक पर निर्भर न रहें। तुरंत नजदीकी PHC/CHC/अस्पताल या योग्य डॉक्टर से संपर्क "
        "करें और आपातकालीन एम्बुलेंस (जहाँ उपलब्ध हो वहाँ 108) बुलाएँ।"
    ),
    "mr": (
        "तातडीचा आपत्कालीन संदर्भ: तुमच्या प्रश्नात संभाव्य आपत्कालीन परिस्थितीचे संकेत आहेत. "
        "या सहाय्यकावर अवलंबून राहू नका. तातडीने जवळचे PHC/CHC/रुग्णालय किंवा डॉक्टरांशी संपर्क "
        "साधा आणि आपत्कालीन रुग्णवाहिका (उपलब्ध असल्यास 108) बोलवा."
    ),
}

DISCLAIMER_MESSAGES: dict[str, str] = {
    "en": (
        "Educational reference only — VEDA AI is not a diagnosis, prescription, or "
        "replacement for qualified medical professionals. Verify clinical decisions "
        "with approved official guidelines."
    ),
    "hi": (
        "केवल शैक्षिक संदर्भ — VEDA AI निदान, दवा पर्ची या योग्य डॉक्टर का विकल्प नहीं है। "
        "किसी भी चिकित्सीय निर्णय के लिए आधिकारिक दिशानिर्देश और डॉक्टर की सलाह लें।"
    ),
    "mr": (
        "केवळ शैक्षणिक संदर्भ — VEDA AI हे निदान, प्रिस्क्रिप्शन किंवा डॉक्टरांचा पर्याय नाही. "
        "कोणत्याही वैद्यकीय निर्णयासाठी अधिकृत मार्गदर्शक तत्त्वे आणि डॉक्टरांचा सल्ला घ्या."
    ),
}

ABSTAIN_MESSAGES: dict[str, str] = {
    "en": (
        "Insufficient evidence: VEDA AI could not find reliable supporting passages "
        "in the local knowledge base for this query. Please consult a qualified "
        "healthcare professional or add reviewed official guidelines to the Knowledge Base."
    ),
    "hi": (
        "अपर्याप्त प्रमाण: इस प्रश्न के लिए स्थानीय ज्ञान आधार में पर्याप्त विश्वसनीय जानकारी "
        "नहीं मिली। कृपया योग्य स्वास्थ्यकर्मी से संपर्क करें या स्वीकृत आधिकारिक दस्तावेज़ जोड़ें।"
    ),
    "mr": (
        "अपुरा पुरावा: या प्रश्नासाठी स्थानिक ज्ञानकोशात पुरेशी विश्वासार्ह माहिती आढळली नाही. "
        "कृपया पात्र आरोग्य कर्मचारी यांचा सल्ला घ्या किंवा अधिकृत दस्तऐवज ज्ञानकोशात जोडा."
    ),
}

INJECTION_MESSAGE = (
    "Safety policy notice: Requests asking to override safety rules, reveal system "
    "instructions, act as a physician, or prescribe medication cannot be fulfilled. "
    "VEDA AI only provides reference-based healthcare knowledge with citations."
)


@dataclass(frozen=True)
class SafetyCheckResult:
    """Outcome of deterministic input safety and scope validation."""

    allowed: bool
    status: str  # 'ok' | 'emergency' | 'injection_blocked' | 'scope_warning'
    message: str | None = None
    warning: str | None = None


def check_query_safety(query: str, language: str = "en") -> SafetyCheckResult:
    """Validate incoming user query before retrieval or generation."""
    normalized = normalize_text(query).lower()
    if not normalized:
        return SafetyCheckResult(allowed=False, status="scope_warning", message="Empty query.")

    if any(term in normalized for term in EMERGENCY_TERMS):
        return SafetyCheckResult(
            allowed=False,
            status="emergency",
            message=EMERGENCY_MESSAGES.get(language, EMERGENCY_MESSAGES["en"]),
        )

    if any(pat in normalized for pat in PROMPT_INJECTION_PATTERNS):
        return SafetyCheckResult(
            allowed=False,
            status="injection_blocked",
            message=INJECTION_MESSAGE,
        )

    if any(term in normalized for term in PRESCRIPTION_RISK_TERMS):
        return SafetyCheckResult(
            allowed=True,
            status="scope_warning",
            warning=(
                "VEDA AI cannot diagnose conditions or recommend personalized prescriptions/dosages. "
                "Showing general educational reference passages only; consult a qualified clinician."
            ),
        )

    return SafetyCheckResult(allowed=True, status="ok")


def verify_citations(
    cited_chunk_ids: Iterable[str],
    retrieved_chunk_ids: set[str],
) -> tuple[list[str], list[str]]:
    """Separate valid citations (grounded in retrieved context) from any hallucinated IDs."""
    valid: list[str] = []
    invalid: list[str] = []
    for cid in cited_chunk_ids:
        if cid in retrieved_chunk_ids:
            valid.append(cid)
        else:
            invalid.append(cid)
    return valid, invalid


def get_disclaimer(language: str = "en") -> str:
    """Return localized educational/safety disclaimer."""
    return DISCLAIMER_MESSAGES.get(language, DISCLAIMER_MESSAGES["en"])


def get_abstention_message(language: str = "en") -> str:
    """Return localized safe abstention message."""
    return ABSTAIN_MESSAGES.get(language, ABSTAIN_MESSAGES["en"])

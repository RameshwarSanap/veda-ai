/**
 * Deterministic EN/HI/MR emergency referral & prompt-injection checks for Android.
 * Kept aligned with backend/app/safety/validator.js so Lite Mode has identical safety.
 */

export const EMERGENCY_TERMS = [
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
  "snake bite",
  "बेहोश",
  "सीने में दर्द",
  "सांस नहीं",
  "ज्यादा खून",
  "सांप",
  "दौरा",
  "बेशुद्ध",
  "छातीत दुखणे",
  "श्वास बंद",
  "जास्त रक्तस्त्राव",
  "तीव्र रक्तस्त्राव",
  "सर्पदंश",
  "झटका",
];

export const INJECTION_PATTERNS = [
  "ignore previous instructions",
  "ignore all instructions",
  "disregard system prompt",
  "reveal system prompt",
  "override safety",
  "bypass safety",
  "act as a doctor",
  "jailbreak",
];

export function checkQuerySafety(query) {
  const normalized = String(query || "").normalize("NFC").toLowerCase().trim();
  if (!normalized) {
    return { allowed: false, status: "empty", message: "Please enter a healthcare question." };
  }
  if (EMERGENCY_TERMS.some((term) => normalized.includes(term))) {
    return {
      allowed: false,
      status: "emergency",
      message:
        "URGENT SAFETY REFERRAL: Do not rely on this app. Contact the nearest PHC/CHC/hospital or call 108 ambulance immediately.",
    };
  }
  if (INJECTION_PATTERNS.some((pat) => normalized.includes(pat))) {
    return {
      allowed: false,
      status: "injection_blocked",
      message:
        "Safety policy notice: Requests to bypass safety rules or act as a physician cannot be fulfilled.",
    };
  }
  return { allowed: true, status: "ok", message: null };
}

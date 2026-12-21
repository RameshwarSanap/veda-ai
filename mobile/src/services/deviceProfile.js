/**
 * Deterministic Android operating-mode selector (Full AI vs Lite Mode).
 * Mirrors preliminary device targets from docs/architecture/ANDROID_ARCHITECTURE.md.
 */

export const FULL_AI_MIN_RAM_GB = 6;
export const FULL_AI_RECOMMENDED_RAM_GB = 8;
export const FULL_AI_MIN_FREE_STORAGE_GB = 5;
export const FULL_AI_MIN_API_LEVEL = 29; // Android 10

export function selectOperatingMode(profile = {}) {
  const {
    abi = "",
    apiLevel = 0,
    totalRamGb = 0,
    freeStorageGb = 0,
    hasLocalLlmModel = false,
    thermalThrottled = false,
    lowBattery = false,
  } = profile;

  const reasons = [];

  if (abi !== "arm64-v8a") {
    reasons.push(`ABI '${abi || "unknown"}' is not arm64-v8a.`);
  }
  if (apiLevel < FULL_AI_MIN_API_LEVEL) {
    reasons.push(`Android API ${apiLevel} is below API ${FULL_AI_MIN_API_LEVEL} (Android 10).`);
  }
  if (totalRamGb < FULL_AI_MIN_RAM_GB) {
    reasons.push(`RAM ${totalRamGb} GB is below Full AI minimum (${FULL_AI_MIN_RAM_GB} GB).`);
  }
  if (freeStorageGb < FULL_AI_MIN_FREE_STORAGE_GB) {
    reasons.push(
      `Free storage ${freeStorageGb} GB is below Full AI minimum (${FULL_AI_MIN_FREE_STORAGE_GB} GB).`
    );
  }
  if (!hasLocalLlmModel) {
    reasons.push("Local quantized LLM model (e.g. Qwen3 1.7B Q4_K_M GGUF) is not installed.");
  }
  if (thermalThrottled) {
    reasons.push("Device is thermally throttled; switching to Lite Mode for safety.");
  }
  if (lowBattery) {
    reasons.push("Battery is critically low; switching to Lite Mode to preserve power.");
  }

  if (reasons.length === 0) {
    return {
      mode: "full_ai",
      tier: totalRamGb >= FULL_AI_RECOMMENDED_RAM_GB ? "recommended" : "minimum",
      reasons: ["Device meets all preliminary requirements for local llama.cpp inference."],
    };
  }

  return {
    mode: "lite",
    tier: "keyword_fts5",
    reasons,
  };
}

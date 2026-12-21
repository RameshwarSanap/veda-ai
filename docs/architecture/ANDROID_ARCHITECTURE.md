# VEDA AI — Standalone Android Architecture (`Full AI` & `Lite` Modes)

## Goal

Operate independently on Android smartphones **without** requiring a Windows PC, remote server, or internet connection during normal usage.

## Adaptive Dual-Mode Architecture

```mermaid
flowchart TD
    UI["React Native Interface\n(Chat / Search / Document Viewer / Settings)"]
    KT["Kotlin Native Bridge\n(Device Capability Detection)"]
    PROF["Mode Selector\n(mobile/src/services/deviceProfile.js)"]
    SAFE["Deterministic Safety Gate\n(mobile/src/services/safety.js\n108 Referral & Injection Guard)"]
    PKG["Offline Knowledge Package Loader\n(.vedapkg.json + Integrity Check)"]
    DB[("On-Device SQLite + FTS5")]
    FULL["Full AI Mode\n(Qwen3 1.7B GGUF Q4_K_M via llama.cpp\n+ Local Embeddings)"]
    LITE["Lite Mode\n(No LLM Required — SQLite FTS5\nCited Passages + Document Viewer)"]

    UI --> SAFE --> PROF
    KT --> PROF
    PKG --> DB
    PROF -->|"ARM64 + Android 10+\n>=6 GB RAM + >=5 GB Free + Model"| FULL
    PROF -->|"Lower RAM / Storage /\nNo Model / Thermal Throttle"| LITE
    FULL --> DB
    LITE --> DB
```

## Preliminary Mode Thresholds (Must Be Benchmarked on Physical Devices)

| Requirement | Full AI Mode (Candidate Minimum) | Lite Mode |
| --- | --- | --- |
| CPU Architecture | `arm64-v8a` (64-bit ARM) | Any supported ARM/x86 Android ABI |
| Android Version | Android 10+ (API 29+) | Android 10+ (API 29+) |
| Total Device RAM | `>= 6 GB` (`8 GB` recommended) | `< 6 GB` supported |
| Free Internal Storage | `>= 5 GB` (model + KB package) | `>= 0.5 GB` |
| Local Model Present | `Qwen3 1.7B Q4_K_M` GGUF | Not required |
| Thermal / Battery Guard | Normal thermal state | Auto-fallback on overheating / critical battery |

## Cross-Platform Data Contract

Android consumes the **exact same `.vedapkg.json` offline knowledge package** exported by the Windows app (`GET /api/packages/export`), ensuring zero duplicate ingestion logic and identical document/page IDs across desktop and mobile.

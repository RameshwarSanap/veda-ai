# VEDA AI — Standalone Android Module (`mobile/`)

This folder holds the shared, unit-tested JavaScript core services for the standalone Android app (React Native + Kotlin + `llama.cpp` + SQLite FTS5).

See [Android Architecture](../docs/architecture/ANDROID_ARCHITECTURE.md) for the full adaptive **Full AI Mode** vs **Lite Mode** design.

## Verified Development Machine Prerequisites (2026-12-21)

| Tool | Status |
| --- | --- |
| `winget` | **`v1.30.320`** (available) |
| Node.js / npm | `v26.15.0` / `11.21.3` |
| Java JDK (`java` / `javac`) | **Not installed** |
| Android Studio | **Not installed** |
| Android SDK / `adb` / `ANDROID_HOME` | **Not installed** |

> **Honest Status:** No APK has been compiled yet because JDK 17, Android Studio, Android SDK, and NDK are not installed on this machine. The shared JS core logic below is implemented and verified with Node's built-in test runner.

## What Is Implemented & Tested Today

- `src/services/deviceProfile.js` — Deterministic `selectOperatingMode()` choosing `full_ai` vs `lite` (ARM64, Android 10+ API 29+, `>= 6 GB` RAM, `>= 5 GB` free storage, local model presence, thermal/battery fallback).
- `src/services/safety.js` — EN/HI/MR emergency referral (`108`) & prompt-injection guard mirrored from the Windows backend.
- `src/services/knowledgeLoader.js` — Validates and searches Windows-exported **`.vedapkg.json`** offline knowledge packages in Lite Mode.
- `tests/core.test.js` — `4/4` passing via `npm --prefix mobile test`.

## Install Android Build Prerequisites (Windows)

```powershell
# 1. Install OpenJDK 17 (recommended for React Native / Gradle)
winget install --id Microsoft.OpenJDK.17 --exact

# 2. Install Android Studio (includes Android SDK Manager, NDK, and adb)
winget install --id Google.AndroidStudio --exact
```

After installing Android Studio, open **SDK Manager** and install:
- Android SDK Platform (API 34+)
- Android SDK Build-Tools
- Android SDK Command-line Tools
- Android NDK (Side by side) + CMake (required for `llama.cpp` native build)
- Set `ANDROID_HOME` to `%LOCALAPPDATA%\Android\Sdk` and add `%LOCALAPPDATA%\Android\Sdk\platform-tools` to `PATH`.

## Run Core Mobile Tests

```powershell
npm --prefix mobile test
```

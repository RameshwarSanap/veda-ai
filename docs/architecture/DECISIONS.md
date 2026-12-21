# VEDA AI — Architecture Decision Records (DECISIONS.md)

Record of key technical and architectural decisions, trade-offs, and verification status.

---

## ADR-001: Offline-First Modular Monolith Architecture

- **Date:** 2026-12-21
- **Status:** Accepted
- **Context:** Target users (ASHA/ANM/community health workers) operate in low-connectivity rural environments with strict privacy needs and zero budget for paid cloud inference APIs.
- **Decision:** Build Windows and Android clients around an offline-first modular monolith with local storage (SQLite + FTS5), local embeddings, local LLM inference, and versioned offline knowledge packages.
- **Trade-offs:** Higher local hardware/storage demands and slower local generation compared to cloud APIs, offset by full offline reliability, privacy, and zero recurring inference cost.

---

## ADR-002: Hardware Baseline & No-CUDA Assumption

- **Date:** 2026-12-21
- **Status:** Accepted (Hardware Verified)
- **Context:** Verified development machine has `AMD Ryzen AI 7 445` (6C/12T), `15.32 GB` RAM, `AMD Radeon 840M` integrated GPU, `NPU Compute Accelerator Device`, and `300.74 GB` free on `C:`. No NVIDIA GPU or CUDA is present.
- **Decision:** Treat CPU-based inference as the guaranteed fallback baseline. Evaluate Ollama/llama.cpp/ONNX Runtime hardware acceleration (Vulkan/ROCm/DirectML/Ryzen AI NPU) only after benchmarking compatibility and stability.
- **Trade-offs:** Keeps development portable and reliable; larger models (e.g., 8B+) may be slow or RAM-constrained on 16 GB.

---

## ADR-003: Incremental, Phase-Gated File Creation

- **Date:** 2026-12-21
- **Status:** Accepted
- **Context:** Master prompt forbids dumping the entire 15-phase codebase at once or creating unnecessary empty folders/placeholders.
- **Decision:** Create directories and files strictly as needed by the active development phase, and verify each feature with tests before moving forward.
- **Trade-offs:** Slower initial file tree growth, much higher correctness, understandability, and zero dead code.

---

## ADR-004: Workspace Folder vs. GitHub Repository Name

- **Date:** 2026-12-21
- **Status:** Proposed (Awaiting User Confirmation if rename desired)
- **Context:** Current active workspace is `c:\Users\Ram Sanap\Desktop\VEDA_AI_Proj`, whereas the master prompt designates local folder `VEDA-AI` and GitHub repository `veda-ai` (Private, branch `main`).
- **Decision:** Initialize Git directly inside the active workspace (`VEDA_AI_Proj`) without moving files outside the workspace; target private GitHub repository name `veda-ai`.
- **Trade-offs:** Avoids disruptive folder renaming mid-session while keeping GitHub repository naming aligned with the master prompt.

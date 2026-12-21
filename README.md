# VEDA AI

**Verified Evidence-driven Digital Assistant**  
*Healthcare Knowledge. Beyond Connectivity.*

An intelligent, offline-first, multilingual (English, Hindi, Marathi) Retrieval-Augmented Generation (RAG) healthcare knowledge assistance prototype designed for frontline healthcare workers (ASHA, ANM, and community health workers) in low-connectivity areas.

> **Disclaimer:** VEDA AI is an educational and research healthcare knowledge assistance prototype. It is **not** a medical diagnosis tool, prescription system, or replacement for qualified medical professionals. Clinical validation has not been performed.

## Key Objectives

- **Offline-First Operation:** Runs locally without internet connectivity or paid cloud inference APIs.
- **Evidence-Grounded Answers:** Hybrid RAG (SQLite FTS5/BM25 + semantic vector search with RRF) with document- and page-level citations.
- **Safety & Abstention:** Refuses to fabricate claims and abstains when sufficient evidence is unavailable; prioritizes urgent professional referral for emergency queries.
- **Multilingual Support:** English, Hindi, and Marathi.
- **Dual Deployment Targets:** Windows desktop application (FastAPI + React) and standalone Android application (React Native + Kotlin + `llama.cpp`, with adaptive Full AI and Lite modes).
- **Privacy by Design:** Local-first processing, localhost-bound backend, no patient-identifiable data collection.

## Architecture

Offline-First Modular Monolith developed incrementally across 15 verified phases.

See:
- [Project Progress Tracker](docs/PROJECT_PROGRESS.md)
- [Architecture Decision Records](docs/architecture/DECISIONS.md)

## Current Status

- **Phase:** Phase 0 — Environment Setup & Repository Initialization
- **Version:** Pre-development
- **Hardware Baseline:** Verified (AMD Ryzen AI 7 445, ~16 GB RAM, Radeon 840M iGPU + NPU, CPU fallback baseline)
- **Git Repository:** Initialized locally on branch `main` (GitHub remote `veda-ai` pending creation)

## License

To be selected and verified before public distribution.

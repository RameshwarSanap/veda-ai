# VEDA AI — Official Healthcare Knowledge Base Guide

> **Rule:** Never treat every PDF as automatically current or approved. Verify **authenticity, publication date, version, geographical applicability (India / Maharashtra), redistribution permission, and clinical review status** before marking any document `approved`.

## Recommended Authoritative Source Organizations

1. **Ministry of Health and Family Welfare (MoHFW), Government of India** — maternal/child health guidelines, UIP immunization schedules, national program SOPs
2. **National Health Mission (NHM)** — ASHA training modules (Modules 1–7, HBNC, HBYC), VHSND guidelines, referral protocols
3. **Maharashtra Public Health Department** — state-specific Marathi (`मराठी`) public health manuals & schemes
4. **Indian Council of Medical Research (ICMR)** — evidence summaries and national treatment/referral guidance
5. **World Health Organization (WHO)** — WASH, hygiene, nutrition, disease prevention awareness
6. **UNICEF India** — maternal/child awareness and immunization communication resources

## Step-by-Step Replacement of `demo_unverified` Data

### 1. Place Verified PDFs into `knowledge_base\raw_pdfs`

```powershell
mkdir -Force "knowledge_base\raw_pdfs"
```

Copy your downloaded `.pdf`, `.txt`, or `.md` guidelines into `knowledge_base\raw_pdfs`.

### 2. Preview & Batch-Ingest (Auto-Embedded with `bge-m3`)

```powershell
# Preview files first
.\.venv\Scripts\python.exe scripts/ingest_folder.py --dir "knowledge_base\raw_pdfs" --dry-run

# Ingest (saved as pending_review until verified by a reviewer)
.\.venv\Scripts\python.exe scripts/ingest_folder.py `
    --dir "knowledge_base\raw_pdfs" `
    --source-org "MoHFW / NHM India" `
    --category "Maternal healthcare" `
    --review-status pending_review
```

### 3. Review & Approve in the UI

Open **`http://127.0.0.1:8000`** → **Knowledge Base**, verify extracted pages/citations, enter reviewer name, and set status to **`approved`**.

### 4. Archive `demo_unverified` Placeholder Docs

```powershell
# Preview what will be archived
.\.venv\Scripts\python.exe scripts/archive_demo_docs.py --dry-run

# Archive DEMO-* placeholders (refuses if no non-demo docs exist unless --force)
.\.venv\Scripts\python.exe scripts/archive_demo_docs.py
```

### 5. Export Official `.vedapkg.json` (Reusable Later for Android!)

In **Knowledge Base**, click **Export .vedapkg.json** to download your SHA-256 verified offline knowledge bundle.

import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";
import FormattedContent from "./FormattedContent.jsx";
import EvalView from "./EvalView.jsx";

/**
 * Dedicated Administrator / Medical Reviewer Console.
 * Holds all technical controls: ingestion, KB management, medical review,
 * AI evaluation, model config (Ollama/bge-m3/FTS5), system logs, and offline packages.
 */
export default function AdminPanel({
  adminTab,
  categories,
  health,
  onRefreshAll,
  onSettingsSaved,
}) {
  const [documents, setDocuments] = useState([]);
  const [activeDoc, setActiveDoc] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [logs, setLogs] = useState([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  // Upload state
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [sourceOrg, setSourceOrg] = useState("");
  const [category, setCategory] = useState("Community health awareness");
  const [version, setVersion] = useState("1.0");
  const [uploading, setUploading] = useState(false);

  // Review state
  const [reviewer, setReviewer] = useState("");
  const [reviewerRole, setReviewerRole] = useState("Medical Officer / Faculty");
  const [reviewStatus, setReviewStatus] = useState("approved");
  const [reviewNotes, setReviewNotes] = useState("");
  const [checkSource, setCheckSource] = useState(false);
  const [checkDate, setCheckDate] = useState(false);
  const [checkRegion, setCheckRegion] = useState(false);

  // Model config state
  const [form, setForm] = useState({
    default_language: "auto",
    retrieval_mode: "hybrid",
    top_k: 4,
    use_local_llm: true,
    ollama_model: "qwen3.5:4b",
    embedding_model: "bge-m3",
    approved_only: false,
  });
  const [reindexing, setReindexing] = useState(false);
  const [saving, setSaving] = useState(false);

  async function loadDocs() {
    try {
      const list = await api.getDocuments();
      setDocuments(list);
      return list;
    } catch (err) {
      setError(err.message);
      return [];
    }
  }

  async function openDoc(docId) {
    try {
      const [detail, rev] = await Promise.all([
        api.getDocument(docId),
        api.getDocumentReviews(docId).catch(() => []),
      ]);
      setActiveDoc(detail);
      setReviews(rev);
      setCheckSource(false);
      setCheckDate(false);
      setCheckRegion(false);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadLogs() {
    try {
      const data = await api.getAdminLogs(120);
      setLogs(data);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    setMsg("");
    setError("");
    if (adminTab === "kb" || adminTab === "review") {
      loadDocs().then((list) => {
        if (list.length > 0 && !activeDoc) openDoc(list[0].doc_id);
      });
    }
    if (adminTab === "logs") {
      loadLogs();
    }
    if (adminTab === "models") {
      api.getSettings().then(setForm).catch((err) => setError(err.message));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminTab]);

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError("");
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (title.trim()) fd.append("title", title.trim());
      if (sourceOrg.trim()) fd.append("source_org", sourceOrg.trim());
      fd.append("category", category);
      fd.append("version", version || "1.0");
      const res = await api.uploadDocument(fd);
      setMsg(
        `${res.message} | Doc ID: ${res.doc_id} | Pages: ${res.page_count} | Chunks: ${res.chunk_count} | Embedded: ${res.embedded_chunks ?? 0}`
      );
      setFile(null);
      setTitle("");
      setSourceOrg("");
      await loadDocs();
      onRefreshAll?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleReview(e) {
    e.preventDefault();
    if (!activeDoc || !reviewer.trim()) return;
    if (reviewStatus === "approved" && !(checkSource && checkDate && checkRegion)) {
      setError("Confirm all 3 verification checkboxes before marking a document Approved.");
      return;
    }
    setError("");
    setMsg("");
    try {
      await api.reviewDocument(activeDoc.doc_id, {
        reviewer: reviewer.trim(),
        status: reviewStatus,
        notes: `[${reviewerRole}] ${reviewNotes.trim() || "Checklist completed."}`,
      });
      setMsg(`Saved review decision '${reviewStatus}' for ${activeDoc.doc_id}.`);
      setReviewer("");
      setReviewNotes("");
      await loadDocs();
      await openDoc(activeDoc.doc_id);
      onRefreshAll?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleArchive(docId) {
    if (!window.confirm(`Archive '${docId}' and remove from active FTS5 search?`)) return;
    setError("");
    setMsg("");
    try {
      const res = await api.archiveDocument(docId);
      setMsg(res.message);
      setActiveDoc(null);
      await loadDocs();
      onRefreshAll?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveModels(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMsg("");
    try {
      const saved = await api.saveSettings({ ...form, top_k: Number(form.top_k) });
      setForm(saved);
      setMsg("Model & retrieval configuration saved to SQLite.");
      onSettingsSaved?.(saved);
      onRefreshAll?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleReindex() {
    setReindexing(true);
    setError("");
    setMsg("");
    try {
      const res = await api.reindexEmbeddings();
      setMsg(res.message);
      onRefreshAll?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setReindexing(false);
    }
  }

  async function handleImportPackage(e) {
    const pkgFile = e.target.files?.[0];
    if (!pkgFile) return;
    setError("");
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("file", pkgFile);
      const res = await api.importPackage(fd);
      setMsg(res.message);
      onRefreshAll?.();
    } catch (err) {
      setError(err.message);
    } finally {
      e.target.value = "";
    }
  }

  return (
    <>
      {msg && <div className="success-banner">{msg}</div>}
      {error && <div className="error-banner">{error}</div>}

      {adminTab === "ingest" && (
        <>
          <div className="page-header">
            <div>
              <h2>Document Ingestion</h2>
              <p>Upload PDF, TXT, or Markdown guidelines with PyMuPDF, Tesseract OCR, SHA-256 dedup, chunking, FTS5 indexing, and auto bge-m3 embedding.</p>
            </div>
          </div>

          <div className="card">
            <form onSubmit={handleUpload} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="form-grid">
                <div className="form-group">
                  <label>File (.pdf, .txt, .md) *</label>
                  <input type="file" accept=".pdf,.txt,.md" onChange={(e) => setFile(e.target.files?.[0] || null)} required />
                </div>
                <div className="form-group">
                  <label>Document Title</label>
                  <input type="text" placeholder="e.g., NHM ASHA Module 6" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Source Organization</label>
                  <input type="text" placeholder="e.g., MoHFW / NHM India" value={sourceOrg} onChange={(e) => setSourceOrg(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Category</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.name}>{cat.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Version</label>
                  <input type="text" value={version} onChange={(e) => setVersion(e.target.value)} />
                </div>
              </div>
              <div>
                <button type="submit" className="btn btn-primary" disabled={uploading || !file}>
                  {uploading ? "Ingesting & Embedding..." : "Ingest & Index Document"}
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3 style={{ margin: "0 0 10px", fontSize: 17 }}>Batch Folder Ingestion CLI</h3>
            <p style={{ margin: "0 0 10px", color: "var(--text-muted)", fontSize: 14.5 }}>
              Place official PDFs in <code>knowledge_base\raw_pdfs</code> and run:
            </p>
            <div className="code-block">
              .\.venv\Scripts\python.exe scripts/ingest_folder.py --dir "knowledge_base\raw_pdfs" --source-org "MoHFW / NHM India" --category "Maternal healthcare"
            </div>
          </div>
        </>
      )}

      {adminTab === "kb" && (
        <>
          <div className="page-header">
            <div>
              <h2>Knowledge Base Management</h2>
              <p>Manage registered documents, SHA-256 checksums, chunks, versions, and archive obsolete entries.</p>
            </div>
          </div>
          <div className="card doc-table-wrap">
            <table className="doc-table">
              <thead>
                <tr>
                  <th>Doc ID</th>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Pages / Chunks</th>
                  <th>SHA-256</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc.doc_id}>
                    <td><code>{doc.doc_id}</code></td>
                    <td><strong>{doc.title}</strong></td>
                    <td>{doc.category}</td>
                    <td>
                      <span className={`badge ${doc.review_status === "approved" ? "badge-green" : "badge-amber"}`}>
                        {doc.review_status}
                      </span>
                    </td>
                    <td>{doc.page_count}p / {doc.chunk_count}c</td>
                    <td><code>{doc.checksum.slice(0, 12)}…</code></td>
                    <td>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleArchive(doc.doc_id)}>
                        Archive
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {adminTab === "review" && (
        <>
          <div className="page-header">
            <div>
              <h2>Medical Document Review</h2>
              <p>Verify source authenticity, publication currency, and regional applicability before approving for field workers.</p>
            </div>
          </div>
          <div className="split-layout">
            <div className="card">
              <div className="doc-list">
                {documents.map((doc) => (
                  <button
                    key={doc.doc_id}
                    type="button"
                    className={`doc-item ${activeDoc?.doc_id === doc.doc_id ? "active" : ""}`}
                    onClick={() => openDoc(doc.doc_id)}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", width: "100%", gap: 8 }}>
                      <code>{doc.doc_id}</code>
                      <span className={`badge ${doc.review_status === "approved" ? "badge-green" : "badge-amber"}`}>
                        {doc.review_status}
                      </span>
                    </div>
                    <strong>{doc.title}</strong>
                  </button>
                ))}
              </div>
            </div>
            <div className="card">
              {!activeDoc ? (
                <div className="empty-state">Select a document to review.</div>
              ) : (
                <>
                  <h3 style={{ margin: "0 0 6px" }}>{activeDoc.title}</h3>
                  <div className="review-stepper">
                    <span className="step-chip done">1. Ingested</span>
                    <span>→</span>
                    <span className={`step-chip ${activeDoc.review_status === "approved" ? "done" : "warn"}`}>
                      2. Medical Review
                    </span>
                    <span>→</span>
                    <span className={`step-chip ${activeDoc.review_status === "approved" ? "done" : ""}`}>
                      3. Approved
                    </span>
                  </div>
                  <form onSubmit={handleReview} style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 18 }}>
                    <div className="form-grid">
                      <div className="form-group">
                        <label>Reviewer Name *</label>
                        <input type="text" value={reviewer} onChange={(e) => setReviewer(e.target.value)} required placeholder="Dr. A. Kulkarni" />
                      </div>
                      <div className="form-group">
                        <label>Role</label>
                        <select value={reviewerRole} onChange={(e) => setReviewerRole(e.target.value)}>
                          <option>Medical Officer / Faculty</option>
                          <option>Nursing / ANM Supervisor</option>
                          <option>Public Health Reviewer</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Decision</label>
                        <select value={reviewStatus} onChange={(e) => setReviewStatus(e.target.value)}>
                          <option value="approved">approved</option>
                          <option value="pending_review">pending_review</option>
                          <option value="rejected">rejected</option>
                          <option value="demo_unverified">demo_unverified</option>
                        </select>
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
                      <label><input type="checkbox" checked={checkSource} onChange={(e) => setCheckSource(e.target.checked)} /> Source organization & authenticity verified</label>
                      <label><input type="checkbox" checked={checkDate} onChange={(e) => setCheckDate(e.target.checked)} /> Publication date & edition are current</label>
                      <label><input type="checkbox" checked={checkRegion} onChange={(e) => setCheckRegion(e.target.checked)} /> Applicable to India / Maharashtra frontline guidance</label>
                    </div>
                    <input type="text" placeholder="Review notes..." value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} />
                    <div>
                      <button type="submit" className="btn btn-primary btn-sm">Save Review Decision</button>
                    </div>
                  </form>

                  {reviews.length > 0 && (
                    <div style={{ marginBottom: 18 }}>
                      <h4 style={{ margin: "0 0 8px" }}>Audit History</h4>
                      {reviews.map((r) => (
                        <div key={r.id} style={{ fontSize: 13.5, color: "var(--text-muted)", marginBottom: 4 }}>
                          <strong>{r.reviewer}</strong> · {r.status} · {r.notes} ({r.reviewed_at.slice(0, 10)})
                        </div>
                      ))}
                    </div>
                  )}

                  {activeDoc.pages.map((p) => (
                    <div key={p.page_number} className="page-card">
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--primary)", marginBottom: 6 }}>
                        Page {p.page_number} · {p.section_heading}
                      </div>
                      <FormattedContent text={p.content} />
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </>
      )}

      {adminTab === "eval" && <EvalView />}

      {adminTab === "models" && (
        <>
          <div className="page-header">
            <div>
              <h2>Model & Retrieval Configuration</h2>
              <p>Configure local Ollama LLM, bge-m3 vector embeddings, SQLite FTS5 mode, and safety filters.</p>
            </div>
          </div>

          {health && (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="meta-bar">
                <span className={`badge ${health.database_ok ? "badge-green" : "badge-red"}`}>SQLite DB: {health.database_ok ? "OK" : "Error"}</span>
                <span className={`badge ${health.fts5_ok ? "badge-green" : "badge-red"}`}>FTS5: {health.fts5_ok ? "OK" : "Error"}</span>
                <span className={`badge ${health.tesseract_ok ? "badge-green" : "badge-amber"}`}>Tesseract OCR: {health.tesseract_ok ? "Installed" : "Missing"}</span>
                <span className={`badge ${health.ollama?.model_ready ? "badge-green" : "badge-amber"}`}>Ollama: {health.ollama?.model_ready ? health.ollama.configured_model : "Offline"}</span>
              </div>
              <div style={{ fontSize: 14.5 }}>
                Documents: <strong>{health.document_count}</strong> · Chunks: <strong>{health.chunk_count}</strong> · Embeddings: <strong>{health.embedded_chunk_count ?? 0}</strong>
              </div>
              <div className="controls-row">
                <button type="button" className="btn btn-secondary btn-sm" disabled={reindexing} onClick={handleReindex}>
                  {reindexing ? "Reindexing..." : "Reindex Local Embeddings (bge-m3)"}
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onRefreshAll}>
                  Refresh Health
                </button>
              </div>
            </div>
          )}

          <div className="card">
            <form onSubmit={handleSaveModels} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Retrieval Mode</label>
                  <select value={form.retrieval_mode} onChange={(e) => setForm({ ...form, retrieval_mode: e.target.value })}>
                    <option value="hybrid">Hybrid RRF (FTS5 BM25 + bge-m3)</option>
                    <option value="keyword">Keyword Only (SQLite FTS5 BM25)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Top-K Passages</label>
                  <input type="number" min={1} max={10} value={form.top_k} onChange={(e) => setForm({ ...form, top_k: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Local Ollama LLM Model</label>
                  <input type="text" value={form.ollama_model} onChange={(e) => setForm({ ...form, ollama_model: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Embedding Model</label>
                  <input type="text" value={form.embedding_model || ""} onChange={(e) => setForm({ ...form, embedding_model: e.target.value })} />
                </div>
              </div>
              <label style={{ fontSize: 15 }}>
                <input type="checkbox" checked={form.use_local_llm} onChange={(e) => setForm({ ...form, use_local_llm: e.target.checked })} /> Enable local Ollama LLM generation
              </label>
              <label style={{ fontSize: 15 }}>
                <input type="checkbox" checked={form.approved_only} onChange={(e) => setForm({ ...form, approved_only: e.target.checked })} /> Restrict worker answers to approved documents only
              </label>
              <div>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving..." : "Save Configuration"}
                </button>
              </div>
            </form>
          </div>
        </>
      )}

      {adminTab === "logs" && (
        <>
          <div className="page-header">
            <div>
              <h2>System Audit Logs</h2>
              <p>Non-sensitive administrative audit trail (zero patient-identifiable data logged).</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadLogs}>Refresh Logs</button>
          </div>
          <div className="card doc-table-wrap">
            <table className="doc-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Event</th>
                  <th>Detail</th>
                  <th>Timestamp (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr><td colSpan={4}>No audit logs recorded yet.</td></tr>
                ) : (
                  logs.map((row) => (
                    <tr key={row.id}>
                      <td>{row.id}</td>
                      <td><span className="badge badge-teal">{row.event_type}</span></td>
                      <td>{row.detail}</td>
                      <td>{row.created_at}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {adminTab === "packages" && (
        <>
          <div className="page-header">
            <div>
              <h2>Offline Knowledge Packages</h2>
              <p>Export or import versioned <code>.vedapkg.json</code> bundles protected by SHA-256 integrity checks (reusable across Windows and Android).</p>
            </div>
          </div>
          <div className="citations-grid">
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <h3 style={{ margin: 0 }}>Export Offline Bundle</h3>
              <p style={{ margin: 0, color: "var(--text-muted)" }}>
                Downloads all active documents, pages, chunks, and metadata with a SHA-256 verification hash.
              </p>
              <a className="btn btn-primary" href={api.exportPackageUrl()} download style={{ alignSelf: "flex-start" }}>
                Download .vedapkg.json
              </a>
            </div>
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <h3 style={{ margin: 0 }}>Import Offline Bundle</h3>
              <p style={{ margin: 0, color: "var(--text-muted)" }}>
                Verifies SHA-256 checksum before importing; rejects tampered files and skips duplicate documents automatically.
              </p>
              <label className="btn btn-secondary" style={{ alignSelf: "flex-start", margin: 0 }}>
                Choose .vedapkg.json File
                <input type="file" accept=".json" style={{ display: "none" }} onChange={handleImportPackage} />
              </label>
            </div>
          </div>
        </>
      )}
    </>
  );
}

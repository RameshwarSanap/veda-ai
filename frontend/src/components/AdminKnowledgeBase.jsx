import React, { useEffect, useMemo, useState } from "react";
import { api } from "../services/api.js";
import FormattedContent from "./FormattedContent.jsx";

async function sha256Hex(file) {
  if (!window.crypto?.subtle || !file) return "";
  const buf = await file.arrayBuffer();
  const digest = await window.crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function statusMeta(status) {
  if (status === "approved") return { label: "Approved · Verified", cls: "badge-green", short: "Verified" };
  if (status === "pending_review") return { label: "Pending review", cls: "badge-amber", short: "Pending review" };
  if (status === "rejected") return { label: "Rejected", cls: "badge-red", short: "Rejected" };
  return { label: "Demo · Unverified", cls: "badge-amber", short: "Demo · Unverified" };
}

export default function AdminKnowledgeBase({ categories, onRefreshAll, openUploadInitially = false }) {
  const [documents, setDocuments] = useState([]);
  const [activeDoc, setActiveDoc] = useState(null);
  const [versions, setVersions] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [pageIdx, setPageIdx] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [viewMode, setViewMode] = useState("formatted"); // 'formatted' | 'pdf'

  // Filters
  const [searchText, setSearchText] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Upload drawer + preview + progress + dedup
  const [showUpload, setShowUpload] = useState(openUploadInitially);
  const [file, setFile] = useState(null);
  const [fileHash, setFileHash] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [previewPdfUrl, setPreviewPdfUrl] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [title, setTitle] = useState("");
  const [sourceOrg, setSourceOrg] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [uploadCat, setUploadCat] = useState("Community health awareness");
  const [uploadVersion, setUploadVersion] = useState("1.0");

  // Review controls
  const [reviewer, setReviewer] = useState("");
  const [reviewerRole, setReviewerRole] = useState("Medical Officer / Faculty");
  const [reviewStatus, setReviewStatus] = useState("approved");
  const [reviewNotes, setReviewNotes] = useState("");
  const [checkSource, setCheckSource] = useState(false);
  const [checkDate, setCheckDate] = useState(false);
  const [checkRegion, setCheckRegion] = useState(false);

  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function loadDocuments() {
    try {
      const list = await api.getDocuments();
      setDocuments(list);
      return list;
    } catch (err) {
      setError(err.message);
      return [];
    }
  }

  async function openDocument(docId) {
    setError("");
    setViewMode("formatted");
    setPageIdx(0);
    setZoom(100);
    try {
      const [detail, verList, revList] = await Promise.all([
        api.getDocument(docId),
        api.getDocumentVersions(docId).catch(() => []),
        api.getDocumentReviews(docId).catch(() => []),
      ]);
      setActiveDoc(detail);
      setVersions(verList);
      setReviews(revList);
      setCheckSource(false);
      setCheckDate(false);
      setCheckRegion(false);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadDocuments().then((list) => {
      if (list.length > 0 && !activeDoc) openDocument(list[0].doc_id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
    };
  }, [previewPdfUrl]);

  async function handleFileSelect(e) {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    setPreviewText("");
    if (previewPdfUrl) {
      URL.revokeObjectURL(previewPdfUrl);
      setPreviewPdfUrl("");
    }
    setFileHash("");
    setError("");
    if (!selected) return;

    if (!title) {
      setTitle(selected.name.replace(/\.(pdf|txt|md)$/i, "").replace(/[_-]+/g, " "));
    }
    try {
      const hash = await sha256Hex(selected);
      setFileHash(hash);
    } catch {
      setFileHash("");
    }

    const lower = selected.name.toLowerCase();
    if (lower.endsWith(".md") || lower.endsWith(".txt")) {
      const txt = await selected.text();
      setPreviewText(txt.slice(0, 6000));
    } else if (lower.endsWith(".pdf")) {
      setPreviewPdfUrl(URL.createObjectURL(selected));
    }
  }

  const duplicateDoc = useMemo(() => {
    if (!fileHash) return null;
    return documents.find((d) => d.checksum.toLowerCase() === fileHash.toLowerCase()) || null;
  }, [fileHash, documents]);

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setUploadProgress(5);
    setError("");
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (title.trim()) fd.append("title", title.trim());
      if (sourceOrg.trim()) fd.append("source_org", sourceOrg.trim());
      if (sourceUrl.trim()) fd.append("source_url", sourceUrl.trim());
      fd.append("category", uploadCat);
      fd.append("version", uploadVersion || "1.0");

      const res = await api.uploadDocumentWithProgress(fd, (pct) => {
        setUploadProgress(pct);
      });
      setUploadProgress(100);
      setMsg(
        res.duplicate
          ? `Duplicate detected — already exists as ${res.doc_id}.`
          : `Ingested '${res.title}' (${res.page_count} page(s), ${res.chunk_count} chunk(s), ${res.embedded_chunks ?? 0} embedded).`
      );
      setFile(null);
      setFileHash("");
      setPreviewText("");
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
      setPreviewPdfUrl("");
      setTitle("");
      setSourceOrg("");
      setSourceUrl("");
      setShowUpload(false);
      await loadDocuments();
      await openDocument(res.doc_id);
      onRefreshAll?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 1200);
    }
  }

  async function handleReview(e) {
    e.preventDefault();
    if (!activeDoc || !reviewer.trim()) return;
    if (reviewStatus === "approved" && !(checkSource && checkDate && checkRegion)) {
      setError("Confirm all 3 verification checkboxes before approving this document.");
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
      setMsg(`Review saved: ${activeDoc.title} is now '${reviewStatus}'.`);
      setReviewer("");
      setReviewNotes("");
      await loadDocuments();
      await openDocument(activeDoc.doc_id);
      onRefreshAll?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleArchive() {
    if (!activeDoc) return;
    if (!window.confirm(`Archive '${activeDoc.title}' and remove it from active search?`)) return;
    try {
      const res = await api.archiveDocument(activeDoc.doc_id);
      setMsg(res.message);
      setActiveDoc(null);
      const list = await loadDocuments();
      if (list.length > 0) await openDocument(list[0].doc_id);
      onRefreshAll?.();
    } catch (err) {
      setError(err.message);
    }
  }

  const totalDocs = documents.length;
  const verifiedCount = documents.filter((d) => d.review_status === "approved").length;
  const pendingCount = documents.filter((d) => d.review_status === "pending_review").length;
  const demoCount = documents.filter((d) => d.review_status === "demo_unverified").length;

  const filteredDocs = documents.filter((doc) => {
    const q = searchText.trim().toLowerCase();
    const matchesSearch =
      !q ||
      doc.title.toLowerCase().includes(q) ||
      doc.doc_id.toLowerCase().includes(q) ||
      doc.source_org.toLowerCase().includes(q);
    const matchesCat = !catFilter || doc.category === catFilter;
    const matchesStatus = !statusFilter || doc.review_status === statusFilter;
    return matchesSearch && matchesCat && matchesStatus;
  });

  const isPdfDoc = Boolean(activeDoc?.file_name && activeDoc.file_name.toLowerCase().endsWith(".pdf"));
  const currentPage = activeDoc?.pages?.[pageIdx] || activeDoc?.pages?.[0] || null;
  const activeStatus = statusMeta(activeDoc?.review_status);

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Knowledge Base</h2>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowUpload((s) => !s)}
        >
          {showUpload ? "Close Upload" : "+ Upload document"}
        </button>
      </div>

      {/* 4 KPI Summary Cards matching mockup */}
      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-value" style={{ color: "var(--text)" }}>{totalDocs}</span>
          <span className="stat-label">Documents</span>
        </div>
        <div className="stat-card">
          <span className="stat-value" style={{ color: "var(--ok-text)" }}>{verifiedCount}</span>
          <span className="stat-label">Verified sources</span>
        </div>
        <div className="stat-card">
          <span className="stat-value" style={{ color: "var(--warn-text)" }}>{pendingCount}</span>
          <span className="stat-label">Pending review</span>
        </div>
        <div className="stat-card">
          <span className="stat-value" style={{ color: "var(--text)" }}>{demoCount}</span>
          <span className="stat-label">Demo sources</span>
        </div>
      </div>

      {msg && <div className="success-banner">{msg}</div>}
      {error && <div className="error-banner">{error}</div>}

      {/* Upload Drawer with Live Preview, Dedup Detection & Progress Bar */}
      {showUpload && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h3 style={{ margin: 0, fontSize: 18 }}>Upload & Preview Before Ingestion</h3>
          <form onSubmit={handleUpload} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="form-grid">
              <div className="form-group">
                <label>File (.pdf, .txt, .md) *</label>
                <input type="file" accept=".pdf,.txt,.md" onChange={handleFileSelect} required />
              </div>
              <div className="form-group">
                <label>Document Title</label>
                <input type="text" placeholder="e.g., Child Healthcare Guidelines" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Source Organization</label>
                <input type="text" placeholder="e.g., MoHFW / NHM India" value={sourceOrg} onChange={(e) => setSourceOrg(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Original Source Link (optional)</label>
                <input type="text" placeholder="https://nhm.gov.in/..." value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Category</label>
                <select value={uploadCat} onChange={(e) => setUploadCat(e.target.value)}>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name}>{cat.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Version</label>
                <input type="text" value={uploadVersion} onChange={(e) => setUploadVersion(e.target.value)} />
              </div>
            </div>

            {fileHash && (
              <div style={{ fontSize: 13, color: "var(--text-subtle)" }}>
                SHA-256: <code>{fileHash.slice(0, 24)}…</code>
              </div>
            )}

            {duplicateDoc && (
              <div className="alert-warning">
                <strong>Duplicate detected!</strong> This exact file already exists as{" "}
                <strong>{duplicateDoc.title}</strong> ({duplicateDoc.doc_id}).{" "}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ marginLeft: 8 }}
                  onClick={() => {
                    openDocument(duplicateDoc.doc_id);
                    setShowUpload(false);
                  }}
                >
                  Open Existing
                </button>
              </div>
            )}

            {previewText && (
              <div className="page-card" style={{ maxHeight: 280, overflowY: "auto" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--primary)", marginBottom: 8 }}>
                  Document Preview (Formatted before ingestion)
                </div>
                <FormattedContent text={previewText} />
              </div>
            )}

            {previewPdfUrl && (
              <div className="page-card">
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--primary)", marginBottom: 8 }}>
                  PDF Preview (before ingestion)
                </div>
                <iframe
                  title="PDF upload preview"
                  src={previewPdfUrl}
                  style={{ width: "100%", height: 320, border: "1px solid var(--border)", borderRadius: 8 }}
                />
              </div>
            )}

            {uploading && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--primary)" }}>
                  {uploadProgress < 100
                    ? `Uploading... ${uploadProgress}%`
                    : "Indexing pages & generating embeddings..."}
                </div>
                <div style={{ height: 10, background: "var(--surface-alt)", borderRadius: 999, overflow: "hidden", border: "1px solid var(--border)" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${uploadProgress}%`,
                      background: "var(--primary)",
                      transition: "width 0.15s ease",
                    }}
                  />
                </div>
              </div>
            )}

            <div className="controls-row">
              <button type="submit" className="btn btn-primary" disabled={uploading || !file || Boolean(duplicateDoc)}>
                {uploading ? "Ingesting..." : "Confirm & Ingest Document"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Main 2-column Knowledge Base layout */}
      <div className="split-layout">
        {/* Left List + Filters */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input
            type="text"
            placeholder="Search documents..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} style={{ fontSize: 13.5, padding: "7px 8px" }}>
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.name}>{cat.name}</option>
              ))}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ fontSize: 13.5, padding: "7px 8px" }}>
              <option value="">All statuses</option>
              <option value="approved">Verified</option>
              <option value="pending_review">Pending review</option>
              <option value="demo_unverified">Demo · Unverified</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div className="doc-list">
            {filteredDocs.length === 0 ? (
              <div className="empty-state" style={{ padding: "20px 8px" }}>No matching documents.</div>
            ) : (
              filteredDocs.map((doc) => {
                const sm = statusMeta(doc.review_status);
                return (
                  <button
                    key={doc.doc_id}
                    type="button"
                    className={`doc-item ${activeDoc?.doc_id === doc.doc_id ? "active" : ""}`}
                    onClick={() => openDocument(doc.doc_id)}
                  >
                    <strong style={{ fontSize: 15 }}>{doc.title}</strong>
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: doc.review_status === "approved" ? "var(--ok-text)" : "var(--warn-text)",
                      }}
                    >
                      {sm.short}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Formatted Document Viewer & Review Controls */}
        <div className="card">
          {!activeDoc ? (
            <div className="empty-state">Select a document to view formatted content, PDF pages, version history, and review logs.</div>
          ) : (
            <>
              <div style={{ marginBottom: 14 }}>
                <h3 style={{ margin: "0 0 4px", fontSize: 23 }}>{activeDoc.title}</h3>
                <div style={{ fontSize: 14, color: "var(--text-subtle)", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                  <span>{activeDoc.category} · Version {activeDoc.version} · {activeDoc.language.toUpperCase()}</span>
                  <span className={`badge ${activeStatus.cls}`}>{activeStatus.label}</span>
                </div>
                <div style={{ fontSize: 14, color: "var(--text-muted)", marginTop: 6 }}>
                  Source: <strong>{activeDoc.source_org}</strong>
                  {activeDoc.source_url && (
                    <>
                      {" · "}
                      <a href={activeDoc.source_url} target="_blank" rel="noreferrer" style={{ color: "var(--primary)", fontWeight: 600 }}>
                        Original Link ↗
                      </a>
                    </>
                  )}
                </div>
              </div>

              {activeDoc.review_status !== "approved" && (
                <div className="alert-warning" style={{ marginBottom: 14 }}>
                  {activeDoc.review_status === "demo_unverified"
                    ? "Demo content — not approved for healthcare guidance"
                    : "Pending medical review — verify source, date, and regional applicability before approving."}
                </div>
              )}

              {/* Viewer Controls: Formatted / Original PDF + Zoom + Page Navigation */}
              <div className="controls-row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
                <div className="controls-row">
                  <button
                    type="button"
                    className={`btn btn-sm ${viewMode === "formatted" ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setViewMode("formatted")}
                  >
                    Formatted View
                  </button>
                  {isPdfDoc && (
                    <button
                      type="button"
                      className={`btn btn-sm ${viewMode === "pdf" ? "btn-primary" : "btn-secondary"}`}
                      onClick={() => setViewMode("pdf")}
                    >
                      Original PDF
                    </button>
                  )}
                </div>

                {viewMode === "formatted" && (
                  <div className="controls-row">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setZoom((z) => Math.max(80, z - 10))}>−</button>
                    <span style={{ fontSize: 13.5, minWidth: 44, textAlign: "center" }}>{zoom}%</span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setZoom((z) => Math.min(150, z + 10))}>+</button>
                  </div>
                )}
              </div>

              {viewMode === "pdf" && isPdfDoc ? (
                <iframe
                  title={`PDF Viewer ${activeDoc.doc_id}`}
                  src={`${api.documentFileUrl(activeDoc.doc_id)}#page=${pageIdx + 1}&zoom=${zoom}`}
                  style={{ width: "100%", height: 520, border: "1px solid var(--border)", borderRadius: 10, marginBottom: 14 }}
                />
              ) : (
                currentPage && (
                  <div className="page-card" style={{ fontSize: `${zoom}%` }}>
                    <FormattedContent text={currentPage.content} />
                  </div>
                )
              )}

              {/* Page Navigation */}
              {activeDoc.pages.length > 0 && (
                <div className="controls-row" style={{ justifyContent: "space-between", marginBottom: 16 }}>
                  <span style={{ fontSize: 13.5, color: "var(--text-subtle)" }}>
                    Page {pageIdx + 1} of {activeDoc.pages.length}
                  </span>
                  <div className="controls-row">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={pageIdx <= 0}
                      onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={pageIdx >= activeDoc.pages.length - 1}
                      onClick={() => setPageIdx((p) => Math.min(activeDoc.pages.length - 1, p + 1))}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}

              {/* Review & Approval Panel */}
              <details className="page-card">
                <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 15, color: "var(--primary)" }}>
                  Reviewer Identity & Approval Audit Logs ({reviews.length})
                </summary>
                <form onSubmit={handleReview} style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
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
                        <option value="approved">Approved</option>
                        <option value="pending_review">Pending review</option>
                        <option value="rejected">Rejected</option>
                        <option value="demo_unverified">Demo · Unverified</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
                    <label><input type="checkbox" checked={checkSource} onChange={(e) => setCheckSource(e.target.checked)} /> Source authenticity verified</label>
                    <label><input type="checkbox" checked={checkDate} onChange={(e) => setCheckDate(e.target.checked)} /> Publication date & edition current</label>
                    <label><input type="checkbox" checked={checkRegion} onChange={(e) => setCheckRegion(e.target.checked)} /> Regionally applicable (India / Maharashtra)</label>
                  </div>
                  <input type="text" placeholder="Optional review notes..." value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} />
                  <div className="controls-row">
                    <button type="submit" className="btn btn-primary btn-sm">Save Review Decision</button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={handleArchive}>Archive Document</button>
                  </div>
                </form>

                {reviews.length > 0 && (
                  <div style={{ marginTop: 12, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                    {reviews.map((r) => (
                      <div key={r.id} style={{ fontSize: 13.5, color: "var(--text-muted)", marginBottom: 4 }}>
                        <strong>{r.reviewer}</strong> · {r.status} · {r.notes} ({r.reviewed_at.slice(0, 10)})
                      </div>
                    ))}
                  </div>
                )}
              </details>

              {/* Version History */}
              <details className="page-card" style={{ marginBottom: 0 }}>
                <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 15, color: "var(--text-muted)" }}>
                  Document Version History ({versions.length})
                </summary>
                <div className="doc-table-wrap" style={{ marginTop: 10 }}>
                  <table className="doc-table">
                    <thead>
                      <tr>
                        <th>Version</th>
                        <th>Status</th>
                        <th>Checksum</th>
                        <th>Added</th>
                      </tr>
                    </thead>
                    <tbody>
                      {versions.map((v) => (
                        <tr key={v.id}>
                          <td><strong>v{v.version}</strong> {v.is_current ? "(current)" : ""}</td>
                          <td>{v.review_status}</td>
                          <td><code>{v.checksum.slice(0, 14)}…</code></td>
                          <td>{v.created_at.slice(0, 10)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </div>
      </div>
    </>
  );
}

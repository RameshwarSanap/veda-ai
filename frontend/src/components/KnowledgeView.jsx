import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";

export default function KnowledgeView({
  categories,
  selectedTarget,
  onClearTarget,
  onDocumentsChanged,
}) {
  const [documents, setDocuments] = useState([]);
  const [activeDoc, setActiveDoc] = useState(null);
  const [highlightPage, setHighlightPage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [uploadMsg, setUploadMsg] = useState("");
  const [uploading, setUploading] = useState(false);

  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [sourceOrg, setSourceOrg] = useState("");
  const [category, setCategory] = useState("Community health awareness");
  const [version, setVersion] = useState("1.0");
  const [reviewer, setReviewer] = useState("");
  const [reviewStatus, setReviewStatus] = useState("approved");
  const [reviewMsg, setReviewMsg] = useState("");
  const [pkgMsg, setPkgMsg] = useState("");

  async function loadDocuments() {
    setLoading(true);
    setError("");
    try {
      const list = await api.getDocuments();
      setDocuments(list);
      return list;
    } catch (err) {
      setError(err.message || "Could not load documents.");
      return [];
    } finally {
      setLoading(false);
    }
  }

  async function openDocument(docId, pageNum = null) {
    setError("");
    try {
      const detail = await api.getDocument(docId);
      setActiveDoc(detail);
      setHighlightPage(pageNum);
    } catch (err) {
      setError(err.message || "Could not load document pages.");
    }
  }

  useEffect(() => {
    loadDocuments().then((list) => {
      if (selectedTarget?.docId) {
        openDocument(selectedTarget.docId, selectedTarget.pageNumber);
        onClearTarget?.();
      } else if (list.length > 0 && !activeDoc) {
        openDocument(list[0].doc_id, null);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTarget?.docId, selectedTarget?.pageNumber]);

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError("");
    setUploadMsg("");

    try {
      const form = new FormData();
      form.append("file", file);
      if (title.trim()) form.append("title", title.trim());
      if (sourceOrg.trim()) form.append("source_org", sourceOrg.trim());
      form.append("category", category);
      form.append("version", version || "1.0");

      const result = await api.uploadDocument(form);
      setUploadMsg(
        `${result.message} (Doc ID: ${result.doc_id}, Pages: ${result.page_count}, Chunks: ${result.chunk_count}, Embedded: ${result.embedded_chunks ?? 0})`
      );
      setFile(null);
      setTitle("");
      setSourceOrg("");
      await loadDocuments();
      await openDocument(result.doc_id, 1);
      onDocumentsChanged?.();
    } catch (err) {
      setError(err.message || "Document upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleReview(e) {
    e.preventDefault();
    if (!activeDoc || !reviewer.trim()) return;
    setError("");
    setReviewMsg("");
    try {
      const res = await api.reviewDocument(activeDoc.doc_id, {
        reviewer: reviewer.trim(),
        status: reviewStatus,
        notes: "Updated from Knowledge Base viewer.",
      });
      setReviewMsg(`Review saved: ${res.doc_id} marked '${res.review_status}' by ${res.reviewer}.`);
      setReviewer("");
      await loadDocuments();
      await openDocument(activeDoc.doc_id, highlightPage);
      onDocumentsChanged?.();
    } catch (err) {
      setError(err.message || "Could not update review status.");
    }
  }

  async function handleArchive() {
    if (!activeDoc) return;
    if (!window.confirm(`Archive '${activeDoc.doc_id}' and remove it from active search?`)) return;
    setError("");
    setReviewMsg("");
    try {
      const res = await api.archiveDocument(activeDoc.doc_id);
      setReviewMsg(res.message);
      setActiveDoc(null);
      const list = await loadDocuments();
      if (list.length > 0) await openDocument(list[0].doc_id, null);
      onDocumentsChanged?.();
    } catch (err) {
      setError(err.message || "Could not archive document.");
    }
  }

  async function handleImportPackage(e) {
    const pkgFile = e.target.files?.[0];
    if (!pkgFile) return;
    setError("");
    setPkgMsg("");
    try {
      const form = new FormData();
      form.append("file", pkgFile);
      const res = await api.importPackage(form);
      setPkgMsg(res.message);
      await loadDocuments();
      onDocumentsChanged?.();
    } catch (err) {
      setError(err.message || "Knowledge package import failed.");
    } finally {
      e.target.value = "";
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Knowledge Base & Document Viewer</h2>
          <p>Inspect page-level sources, ingest PDF/TXT/MD, and export/import SHA-256 verified offline packages.</p>
        </div>
        <div className="controls-row">
          <a className="btn btn-secondary btn-sm" href={api.exportPackageUrl()} download>
            Export .vedapkg.json
          </a>
          <label className="btn btn-secondary btn-sm" style={{ margin: 0 }}>
            Import Package
            <input type="file" accept=".json" style={{ display: "none" }} onChange={handleImportPackage} />
          </label>
        </div>
      </div>
      {pkgMsg && <div className="success-banner">{pkgMsg}</div>}

      <div className="card">
        <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Upload & Ingest Local Document (.pdf, .txt, .md)</h3>
        <form onSubmit={handleUpload} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="form-grid">
            <div className="form-group">
              <label>Document File *</label>
              <input
                type="file"
                accept=".pdf,.txt,.md"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                required
              />
            </div>
            <div className="form-group">
              <label>Document Title</label>
              <input
                type="text"
                placeholder="e.g., NHM ASHA Module 6"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Source Organization</label>
              <input
                type="text"
                placeholder="e.g., MoHFW / NHM India"
                value={sourceOrg}
                onChange={(e) => setSourceOrg(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Healthcare Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>{cat.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Version</label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
              />
            </div>
          </div>
          <div>
            <button type="submit" className="btn btn-primary" disabled={uploading || !file}>
              {uploading ? "Ingesting & Indexing..." : "Ingest into Local SQLite + FTS5"}
            </button>
          </div>
        </form>
        {uploadMsg && <div className="success-banner" style={{ marginTop: 12 }}>{uploadMsg}</div>}
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="split-layout">
        <div className="card">
          <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>
            Registered Documents ({documents.length})
          </h3>
          {loading && documents.length === 0 ? (
            <div className="empty-state">Loading documents...</div>
          ) : (
            <div className="doc-list">
              {documents.map((doc) => (
                <button
                  key={doc.doc_id}
                  type="button"
                  className={`doc-item ${activeDoc?.doc_id === doc.doc_id ? "active" : ""}`}
                  onClick={() => openDocument(doc.doc_id, null)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 6, width: "100%" }}>
                    <strong style={{ fontSize: 12.5, color: "#0f766e" }}>{doc.doc_id}</strong>
                    <span className={`badge ${doc.review_status === "approved" ? "badge-green" : "badge-amber"}`}>
                      {doc.review_status}
                    </span>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{doc.title}</div>
                  <div style={{ fontSize: 11.5, color: "#64748b" }}>
                    {doc.category} · {doc.page_count}p · {doc.chunk_count} chunks · {doc.language.toUpperCase()}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          {!activeDoc ? (
            <div className="empty-state">Select a document to inspect extracted pages and metadata.</div>
          ) : (
            <>
              <div style={{ marginBottom: 14, borderBottom: "1px solid #e2e8f0", paddingBottom: 12 }}>
                <div className="meta-bar" style={{ marginBottom: 6 }}>
                  <span className="badge badge-teal">{activeDoc.doc_id}</span>
                  <span className="badge badge-slate">v{activeDoc.version}</span>
                  <span className={`badge ${activeDoc.review_status === "approved" ? "badge-green" : "badge-amber"}`}>
                    {activeDoc.review_status}
                  </span>
                </div>
                <h3 style={{ margin: "0 0 4px" }}>{activeDoc.title}</h3>
                <div style={{ fontSize: 12.5, color: "#475569" }}>
                  Org: {activeDoc.source_org} | Category: {activeDoc.category} | SHA-256:{" "}
                  <code>{activeDoc.checksum.slice(0, 16)}…</code>
                </div>
                <form className="controls-row" style={{ marginTop: 10 }} onSubmit={handleReview}>
                  <input
                    type="text"
                    placeholder="Reviewer name"
                    value={reviewer}
                    onChange={(e) => setReviewer(e.target.value)}
                    style={{ maxWidth: 180, padding: "6px 10px", fontSize: 12.5 }}
                    required
                  />
                  <select
                    value={reviewStatus}
                    onChange={(e) => setReviewStatus(e.target.value)}
                    style={{ padding: "6px 10px", fontSize: 12.5 }}
                  >
                    <option value="approved">approved</option>
                    <option value="pending_review">pending_review</option>
                    <option value="rejected">rejected</option>
                    <option value="demo_unverified">demo_unverified</option>
                  </select>
                  <button type="submit" className="btn btn-secondary btn-sm">
                    Save Review Status
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleArchive}>
                    Archive Doc
                  </button>
                </form>
                {reviewMsg && <div className="success-banner" style={{ marginTop: 8 }}>{reviewMsg}</div>}
              </div>

              {activeDoc.pages.map((page) => (
                <div
                  key={page.page_number}
                  className={`page-card ${highlightPage === page.page_number ? "highlight" : ""}`}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#0f766e", marginBottom: 6 }}>
                    Page {page.page_number}
                    {page.section_heading ? ` — ${page.section_heading}` : ""}
                  </div>
                  <div style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                    {page.content}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </>
  );
}

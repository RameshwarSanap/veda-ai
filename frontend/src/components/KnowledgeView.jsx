import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";
import FormattedContent from "./FormattedContent.jsx";

export default function KnowledgeView({
  ui,
  categories,
  selectedTarget,
  onClearTarget,
  onDocumentsChanged,
}) {
  const [documents, setDocuments] = useState([]);
  const [activeDoc, setActiveDoc] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [highlightPage, setHighlightPage] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [filterStatus, setFilterStatus] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [uploading, setUploading] = useState(false);

  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [sourceOrg, setSourceOrg] = useState("");
  const [category, setCategory] = useState("Community health awareness");
  const [version, setVersion] = useState("1.0");

  const [reviewer, setReviewer] = useState("");
  const [reviewerRole, setReviewerRole] = useState("Medical Officer / Faculty");
  const [reviewStatus, setReviewStatus] = useState("approved");
  const [reviewNotes, setReviewNotes] = useState("");
  const [checkSource, setCheckSource] = useState(false);
  const [checkDate, setCheckDate] = useState(false);
  const [checkRegion, setCheckRegion] = useState(false);

  async function loadDocuments() {
    setLoading(true);
    try {
      const list = await api.getDocuments();
      setDocuments(list);
      return list;
    } catch (err) {
      setError(err.message || "Could not load library.");
      return [];
    } finally {
      setLoading(false);
    }
  }

  async function openDocument(docId, pageNum = null) {
    setError("");
    try {
      const [detail, revHistory] = await Promise.all([
        api.getDocument(docId),
        api.getDocumentReviews(docId).catch(() => []),
      ]);
      setActiveDoc(detail);
      setReviews(revHistory);
      setHighlightPage(pageNum);
      setCheckSource(false);
      setCheckDate(false);
      setCheckRegion(false);
    } catch (err) {
      setError(err.message || "Could not open document.");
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

  async function handleSearch(e) {
    e.preventDefault();
    if (!searchText.trim()) {
      setSearchResults(null);
      return;
    }
    setError("");
    try {
      const data = await api.search({ q: searchText.trim(), top_k: 8 });
      setSearchResults(data.results || []);
    } catch (err) {
      setError(err.message || "Search failed.");
    }
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError("");
    setFeedback("");
    try {
      const form = new FormData();
      form.append("file", file);
      if (title.trim()) form.append("title", title.trim());
      if (sourceOrg.trim()) form.append("source_org", sourceOrg.trim());
      form.append("category", category);
      form.append("version", version || "1.0");
      const res = await api.uploadDocument(form);
      setFeedback(`Added '${res.title}' (${res.page_count} page(s)). Status: Needs Review.`);
      setFile(null);
      setTitle("");
      setSourceOrg("");
      await loadDocuments();
      await openDocument(res.doc_id, 1);
      onDocumentsChanged?.();
    } catch (err) {
      setError(err.message || "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleReview(e) {
    e.preventDefault();
    if (!activeDoc || !reviewer.trim()) return;
    if (reviewStatus === "approved" && !(checkSource && checkDate && checkRegion)) {
      setError("To mark a document as Approved, please confirm all 3 verification checkboxes.");
      return;
    }
    setError("");
    setFeedback("");
    try {
      const combinedNotes = `[${reviewerRole}] ${reviewNotes.trim() || "Verified checklist completed."}`;
      await api.reviewDocument(activeDoc.doc_id, {
        reviewer: reviewer.trim(),
        status: reviewStatus,
        notes: combinedNotes,
      });
      setFeedback(`Review saved: '${activeDoc.title}' is now ${ui.statusLabels[reviewStatus] || reviewStatus}.`);
      setReviewer("");
      setReviewNotes("");
      await loadDocuments();
      await openDocument(activeDoc.doc_id, highlightPage);
      onDocumentsChanged?.();
    } catch (err) {
      setError(err.message || "Could not save review.");
    }
  }

  async function handleArchive() {
    if (!activeDoc) return;
    if (!window.confirm(`Remove '${activeDoc.title}' from the active Health Library?`)) return;
    try {
      await api.archiveDocument(activeDoc.doc_id);
      setFeedback(`Archived '${activeDoc.title}'.`);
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
    setFeedback("");
    try {
      const form = new FormData();
      form.append("file", pkgFile);
      const res = await api.importPackage(form);
      setFeedback(res.message);
      await loadDocuments();
      onDocumentsChanged?.();
    } catch (err) {
      setError(err.message || "Package import failed.");
    } finally {
      e.target.value = "";
    }
  }

  function statusBadge(status) {
    if (status === "approved") return "badge-green";
    if (status === "rejected") return "badge-red";
    return "badge-amber";
  }

  const visibleDocs =
    filterStatus === "all" ? documents : documents.filter((d) => d.review_status === filterStatus);

  return (
    <>
      <div className="page-header">
        <div>
          <h2>{ui.libraryHeading}</h2>
          <p>{ui.librarySub}</p>
        </div>
        <div className="controls-row">
          <a className="btn btn-secondary btn-sm" href={api.exportPackageUrl()} download>
            Export Library
          </a>
          <label className="btn btn-secondary btn-sm" style={{ margin: 0 }}>
            Import Library
            <input type="file" accept=".json" style={{ display: "none" }} onChange={handleImportPackage} />
          </label>
        </div>
      </div>

      <div className="card">
        <form className="controls-row" onSubmit={handleSearch}>
          <input
            type="text"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="Search guides (e.g., pregnancy, vaccination, dengue, टीकाकरण, लसीकरण)..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="approved">{ui.statusLabels.approved}</option>
            <option value="pending_review">{ui.statusLabels.pending_review}</option>
            <option value="demo_unverified">{ui.statusLabels.demo_unverified}</option>
          </select>
          <button type="submit" className="btn btn-primary">Search</button>
          {searchResults !== null && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setSearchResults(null);
                setSearchText("");
              }}
            >
              Clear
            </button>
          )}
        </form>

        {searchResults !== null && (
          <div style={{ marginTop: 16 }}>
            {searchResults.length === 0 ? (
              <div className="empty-state">No matching healthcare passages found.</div>
            ) : (
              <div className="citations-grid">
                {searchResults.map((hit) => (
                  <div key={hit.chunk_id} className="citation-card">
                    <strong>{hit.title} · Page {hit.page_number}</strong>
                    <div style={{ fontSize: 13.5, color: "var(--text-subtle)" }}>{hit.category}</div>
                    <FormattedContent text={hit.content.slice(0, 260) + (hit.content.length > 260 ? "..." : "")} />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ alignSelf: "flex-start" }}
                      onClick={() => openDocument(hit.doc_id, hit.page_number)}
                    >
                      {ui.openPage} {hit.page_number} →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <details className="card">
        <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 16, color: "var(--primary)" }}>
          + Add Official Healthcare Document (PDF, TXT, or Markdown)
        </summary>
        <form onSubmit={handleUpload} style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 16 }}>
          <div className="form-grid">
            <div className="form-group">
              <label>Document File *</label>
              <input type="file" accept=".pdf,.txt,.md" onChange={(e) => setFile(e.target.files?.[0] || null)} required />
            </div>
            <div className="form-group">
              <label>Document Title</label>
              <input type="text" placeholder="e.g., NHM ASHA Training Module" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Issuing Organization</label>
              <input type="text" placeholder="e.g., MoHFW / NHM India" value={sourceOrg} onChange={(e) => setSourceOrg(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Topic</label>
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
              {uploading ? "Adding document..." : "Add to Health Library"}
            </button>
          </div>
        </form>
      </details>

      {feedback && <div className="success-banner">{feedback}</div>}
      {error && <div className="error-banner">{error}</div>}

      <div className="split-layout">
        <div className="card">
          <h3 style={{ margin: "0 0 12px", fontSize: 17 }}>
            Documents ({visibleDocs.length})
          </h3>
          {loading && visibleDocs.length === 0 ? (
            <div className="empty-state">Loading library...</div>
          ) : (
            <div className="doc-list">
              {visibleDocs.map((doc) => (
                <button
                  key={doc.doc_id}
                  type="button"
                  className={`doc-item ${activeDoc?.doc_id === doc.doc_id ? "active" : ""}`}
                  onClick={() => openDocument(doc.doc_id, null)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, width: "100%", alignItems: "center" }}>
                    <span style={{ fontSize: 13, color: "var(--text-subtle)" }}>{doc.category}</span>
                    <span className={`badge ${statusBadge(doc.review_status)}`}>
                      {ui.statusLabels[doc.review_status] || doc.review_status}
                    </span>
                  </div>
                  <div style={{ fontSize: 15.5, fontWeight: 700 }}>{doc.title}</div>
                  <div style={{ fontSize: 13, color: "var(--text-subtle)" }}>
                    {doc.page_count} page(s) · v{doc.version}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          {!activeDoc ? (
            <div className="empty-state">Select a document from the left to read formatted sections and review status.</div>
          ) : (
            <>
              <div style={{ marginBottom: 16, borderBottom: "1px solid var(--border)", paddingBottom: 14 }}>
                <div className="meta-bar" style={{ marginBottom: 8 }}>
                  <span className={`badge ${statusBadge(activeDoc.review_status)}`}>
                    {ui.statusLabels[activeDoc.review_status] || activeDoc.review_status}
                  </span>
                  <span className="badge badge-teal">{activeDoc.category}</span>
                  <span className="badge badge-slate">Version {activeDoc.version}</span>
                </div>
                <h3 style={{ margin: "0 0 6px", fontSize: 22 }}>{activeDoc.title}</h3>
                <div style={{ fontSize: 14, color: "var(--text-muted)" }}>
                  Issued by: <strong>{activeDoc.source_org}</strong>
                </div>

                <div className="review-stepper">
                  <span className="step-chip done">1. Added</span>
                  <span>→</span>
                  <span className={`step-chip ${activeDoc.review_status === "approved" ? "done" : "warn"}`}>
                    2. Medical Review
                  </span>
                  <span>→</span>
                  <span className={`step-chip ${activeDoc.review_status === "approved" ? "done" : ""}`}>
                    3. Approved for Use
                  </span>
                </div>

                {activeDoc.review_status === "demo_unverified" && (
                  <div className="alert-warning" style={{ marginTop: 8 }}>
                    This is a <strong>Demo Sample</strong> document for testing. Replace it with an official guideline and complete Medical Review before real-world use.
                  </div>
                )}
              </div>

              {activeDoc.pages.map((page) => (
                <div
                  key={page.page_number}
                  className={`page-card ${highlightPage === page.page_number ? "highlight" : ""}`}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--primary)", marginBottom: 10 }}>
                    Page {page.page_number}
                    {page.section_heading ? ` · ${page.section_heading}` : ""}
                  </div>
                  <FormattedContent text={page.content} />
                </div>
              ))}

              <details className="page-card" style={{ marginTop: 18 }}>
                <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 15.5, color: "var(--primary)" }}>
                  Medical Review & Approval Controls
                </summary>
                <form onSubmit={handleReview} style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 14 }}>
                  <div className="form-grid">
                    <div className="form-group">
                      <label>Reviewer Name *</label>
                      <input type="text" value={reviewer} onChange={(e) => setReviewer(e.target.value)} required placeholder="e.g., Dr. A. Kulkarni" />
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
                        <option value="pending_review">Needs Review</option>
                        <option value="rejected">Rejected</option>
                        <option value="demo_unverified">Demo Sample</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
                    <label><input type="checkbox" checked={checkSource} onChange={(e) => setCheckSource(e.target.checked)} /> Source organization & authenticity verified</label>
                    <label><input type="checkbox" checked={checkDate} onChange={(e) => setCheckDate(e.target.checked)} /> Publication date & edition are current</label>
                    <label><input type="checkbox" checked={checkRegion} onChange={(e) => setCheckRegion(e.target.checked)} /> Applicable to India / Maharashtra frontline guidance</label>
                  </div>
                  <input type="text" placeholder="Optional review notes..." value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} />
                  <div className="controls-row">
                    <button type="submit" className="btn btn-primary btn-sm">Save Review Decision</button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={handleArchive}>Archive Document</button>
                  </div>
                </form>

                {reviews.length > 0 && (
                  <div style={{ marginTop: 14, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>Review History</div>
                    {reviews.map((r) => (
                      <div key={r.id} style={{ fontSize: 13.5, color: "var(--text-muted)", marginBottom: 4 }}>
                        <strong>{r.reviewer}</strong> · {ui.statusLabels[r.status] || r.status} · {r.notes} ({r.reviewed_at.slice(0, 10)})
                      </div>
                    ))}
                  </div>
                )}
              </details>
            </>
          )}
        </div>
      </div>
    </>
  );
}

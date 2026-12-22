import React, { useEffect, useState } from "react";
import { X, ExternalLink, FileText } from "lucide-react";
import { api } from "../services/api.js";
import FormattedContent from "./FormattedContent.jsx";

export default function SourcePreviewModal({ target, onClose, onOpenFullLibrary }) {
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!target?.docId) return;
    setLoading(true);
    setError("");
    api
      .getDocument(target.docId)
      .then((d) => setDoc(d))
      .catch((err) => setError(err.message || "Could not load source document."))
      .finally(() => setLoading(false));
  }, [target?.docId]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!target) return null;

  const matchedPage =
    doc?.pages?.find((p) => p.page_number === target.pageNumber) || doc?.pages?.[0] || null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Source document preview">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <FileText size={18} color="var(--accent)" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {doc?.title || target.title || target.docId}
              </div>
              <div style={{ fontSize: 12.5, color: "var(--text-subtle)" }}>
                Page {target.pageNumber} {doc?.source_org ? `· ${doc.source_org}` : ""}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onOpenFullLibrary?.(target.docId, target.pageNumber);
                onClose?.();
              }}
            >
              <ExternalLink size={14} /> Open Library
            </button>
            <button type="button" className="icon-btn lg" onClick={onClose} aria-label="Close source preview">
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="modal-body">
          {loading && (
            <div className="skeleton-lines">
              <div className="skeleton-bar" style={{ width: "80%" }} />
              <div className="skeleton-bar" style={{ width: "95%" }} />
              <div className="skeleton-bar" style={{ width: "65%" }} />
            </div>
          )}
          {error && <div className="error-banner">{error}</div>}
          {!loading && doc && (
            <>
              <div className="meta-bar" style={{ marginBottom: 12 }}>
                <span className={`badge ${doc.review_status === "approved" ? "badge-green" : "badge-amber"}`}>
                  {doc.review_status === "approved" ? "Approved source" : doc.review_status === "demo_unverified" ? "Demo · Unverified" : doc.review_status}
                </span>
                <span className="badge badge-slate">{doc.category}</span>
                <span className="badge badge-slate">Version {doc.version}</span>
              </div>
              {matchedPage ? (
                <FormattedContent text={matchedPage.content} />
              ) : (
                <div className="empty-state">Page content not available.</div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

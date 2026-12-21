import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";
import FormattedContent from "./FormattedContent.jsx";

/**
 * Clean read-only Health Library for frontline Healthcare Workers (ASHA/ANM).
 * Zero technical jargon (no SHA-256, chunk counts, FTS5, or JSON package controls).
 */
export default function HealthLibraryView({ ui, categories, selectedTarget, onClearTarget }) {
  const [documents, setDocuments] = useState([]);
  const [activeDoc, setActiveDoc] = useState(null);
  const [highlightPage, setHighlightPage] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadDocuments() {
    setLoading(true);
    try {
      const list = await api.getDocuments();
      setDocuments(list);
      return list;
    } catch (err) {
      setError(err.message || "Could not load health library.");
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
      setError(err.message || "Could not open guide.");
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
      const data = await api.search({
        q: searchText.trim(),
        category: selectedCategory || "",
        top_k: 8,
      });
      setSearchResults(data.results || []);
    } catch (err) {
      setError(err.message || "Search failed.");
    }
  }

  function statusBadge(status) {
    if (status === "approved") return "badge-green";
    if (status === "rejected") return "badge-red";
    return "badge-amber";
  }

  const filteredDocs = selectedCategory
    ? documents.filter((d) => d.category === selectedCategory)
    : documents;

  return (
    <>
      <div className="page-header">
        <div>
          <h2>{ui.libraryHeading}</h2>
          <p>{ui.librarySub}</p>
        </div>
      </div>

      <div className="card">
        <form className="controls-row" onSubmit={handleSearch}>
          <input
            type="text"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="Search health guides (e.g., pregnancy, vaccination, dengue, लसीकरण)..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)}>
            <option value="">{ui.allTopics}</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.name}>
                {cat.name}
              </option>
            ))}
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
              <div className="empty-state">No matching healthcare guidance found.</div>
            ) : (
              <div className="citations-grid">
                {searchResults.map((hit) => (
                  <div key={hit.chunk_id} className="citation-card">
                    <strong>{hit.title} · Page {hit.page_number}</strong>
                    <div style={{ fontSize: 13.5, color: "var(--text-subtle)" }}>{hit.category}</div>
                    <FormattedContent
                      text={hit.content.slice(0, 260) + (hit.content.length > 260 ? "..." : "")}
                    />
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

      {error && <div className="error-banner">{error}</div>}

      <div className="split-layout">
        <div className="card">
          <h3 style={{ margin: "0 0 12px", fontSize: 17 }}>
            Available Guides ({filteredDocs.length})
          </h3>
          {loading && filteredDocs.length === 0 ? (
            <div className="empty-state">Loading guides...</div>
          ) : (
            <div className="doc-list">
              {filteredDocs.map((doc) => (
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
                    {doc.page_count} page(s)
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          {!activeDoc ? (
            <div className="empty-state">Select a health guide on the left to read it clearly.</div>
          ) : (
            <>
              <div style={{ marginBottom: 16, borderBottom: "1px solid var(--border)", paddingBottom: 14 }}>
                <div className="meta-bar" style={{ marginBottom: 8 }}>
                  <span className={`badge ${statusBadge(activeDoc.review_status)}`}>
                    {ui.statusLabels[activeDoc.review_status] || activeDoc.review_status}
                  </span>
                  <span className="badge badge-teal">{activeDoc.category}</span>
                </div>
                <h3 style={{ margin: "0 0 6px", fontSize: 22 }}>{activeDoc.title}</h3>
                <div style={{ fontSize: 14, color: "var(--text-muted)" }}>
                  Source: <strong>{activeDoc.source_org}</strong>
                </div>
                {activeDoc.review_status === "demo_unverified" && (
                  <div className="alert-warning" style={{ marginTop: 10 }}>
                    This guide is a <strong>Demo Sample</strong> for learning. Ask your Administrator to add verified official guidelines.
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
            </>
          )}
        </div>
      </div>
    </>
  );
}

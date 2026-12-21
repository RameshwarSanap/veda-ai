import React, { useState } from "react";
import { api } from "../services/api.js";

export default function SearchView({ categories, onOpenCitation }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [response, setResponse] = useState(null);

  async function runSearch(e) {
    e?.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError("");
    try {
      const data = await api.search({ q: query.trim(), category, top_k: 10 });
      setResponse(data);
    } catch (err) {
      setError(err.message || "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Offline Knowledge Search</h2>
          <p>Fast SQLite FTS5 BM25 & Unicode passage search across local healthcare documents.</p>
        </div>
      </div>

      <div className="card">
        <form className="controls-row" onSubmit={runSearch}>
          <input
            type="text"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="Search terms (e.g., antenatal, handwashing, dengue, टीकाकरण, लसीकरण)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.name}>
                {cat.name} ({cat.document_count})
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-primary" disabled={loading || !query.trim()}>
            {loading ? "Searching..." : "Search"}
          </button>
        </form>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {response && (
        <div className="card">
          <div className="meta-bar" style={{ marginBottom: 12 }}>
            <strong>{response.total} passage(s) found</strong>
            <span className="badge badge-teal">Mode: {response.retrieval_mode}</span>
            <span className="badge badge-slate">Lang: {response.detected_language.toUpperCase()}</span>
          </div>

          {response.results.length === 0 ? (
            <div className="empty-state">No matching passages found in the local knowledge base.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {response.results.map((item) => (
                <div key={item.chunk_id} className="citation-card">
                  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                    <strong>{item.title} ({item.doc_id} · Page {item.page_number})</strong>
                    <div style={{ display: "flex", gap: 6 }}>
                      <span className="badge badge-teal">{item.category}</span>
                      <span className="badge badge-amber">{item.review_status}</span>
                      <span className="badge badge-slate">score {item.score.toFixed(2)}</span>
                    </div>
                  </div>
                  <div style={{ fontSize: 11.5, color: "#64748b" }}>
                    Section: {item.section_heading || "—"} | Org: {item.source_org}
                  </div>
                  <p style={{ margin: "4px 0", lineHeight: 1.55, color: "#0f172a" }}>{item.content}</p>
                  <div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onOpenCitation(item.doc_id, item.page_number)}
                    >
                      View in Document Viewer →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

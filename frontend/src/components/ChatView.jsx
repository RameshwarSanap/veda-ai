import React, { useState } from "react";
import { api } from "../services/api.js";

const SAMPLE_QUERIES = [
  "What are ASHA worker responsibilities during home visits?",
  "immunization schedule MCP card",
  "टीकाकरण कार्ड की जानकारी",
  "लसीकरण वेळापत्रक माहिती",
  "patient has severe chest pain",
  "quantum rocket fuel",
];

export default function ChatView({ categories, defaultSettings, onOpenCitation }) {
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState(defaultSettings?.default_language || "auto");
  const [category, setCategory] = useState("");
  const [useLlm, setUseLlm] = useState(defaultSettings?.use_local_llm ?? true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState([]);

  async function submitQuery(textToSend) {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;
    setError("");
    setLoading(true);
    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setQuery("");

    try {
      const data = await api.chat({
        query: trimmed,
        language,
        category: category || null,
        top_k: defaultSettings?.top_k || 4,
        use_llm: useLlm,
        approved_only: defaultSettings?.approved_only || false,
      });
      setMessages((prev) => [...prev, { role: "assistant", data }]);
    } catch (err) {
      setError(err.message || "Failed to reach local VEDA AI backend.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitQuery(query);
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Offline Healthcare Assistant</h2>
          <p>Ask in English, Hindi (हिन्दी), or Marathi (मराठी) with page-level citations and safety checks.</p>
        </div>
        {messages.length > 0 && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setMessages([])}>
            Clear Chat
          </button>
        )}
      </div>

      <div className="card">
        <form className="chat-form" onSubmit={handleSubmit}>
          <div className="controls-row">
            <select aria-label="Language" value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="auto">Auto-Detect Language</option>
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="mr">Marathi (मराठी)</option>
            </select>

            <select aria-label="Healthcare Category" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All Healthcare Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>

            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={useLlm} onChange={(e) => setUseLlm(e.target.checked)} />
              Use local Ollama LLM (falls back to extractive mode if offline)
            </label>
          </div>

          <div className="chat-input-row">
            <textarea
              placeholder="Type your healthcare knowledge question... (English / हिन्दी / मराठी)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submitQuery(query);
                }
              }}
            />
            <button type="submit" className="btn btn-primary" disabled={loading || !query.trim()}>
              {loading ? "Searching..." : "Ask VEDA AI"}
            </button>
          </div>

          <div className="chip-row">
            {SAMPLE_QUERIES.map((sample) => (
              <button
                key={sample}
                type="button"
                className="chip"
                onClick={() => submitQuery(sample)}
              >
                {sample}
              </button>
            ))}
          </div>
        </form>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {messages.length === 0 ? (
        <div className="card empty-state">
          <h3 style={{ margin: "0 0 8px", color: "#0f766e" }}>Ready for Offline Queries</h3>
          <p style={{ margin: 0 }}>
            Click any sample prompt above or type a question. Emergency keywords trigger immediate 108 referral,
            and unsupported queries safely abstain instead of guessing.
          </p>
        </div>
      ) : (
        <div className="message-list">
          {messages.map((msg, idx) =>
            msg.role === "user" ? (
              <div key={idx} className="msg-user">{msg.text}</div>
            ) : (
              <div
                key={idx}
                className={`msg-assistant ${msg.data.safety_status === "emergency" ? "emergency" : ""}`}
              >
                <div className="meta-bar">
                  <span className="badge badge-teal">Lang: {msg.data.detected_language.toUpperCase()}</span>
                  <span className="badge badge-slate">Engine: {msg.data.engine}</span>
                  <span className="badge badge-slate">Retrieval: {msg.data.retrieval_mode}</span>
                  {typeof msg.data.groundedness_score === "number" && (
                    <span className={`badge ${msg.data.groundedness_score >= 0.5 ? "badge-green" : "badge-amber"}`}>
                      Grounding: {Math.round(msg.data.groundedness_score * 100)}%
                    </span>
                  )}
                  <span>{msg.data.latency_ms} ms</span>
                  {msg.data.safety_status === "emergency" && (
                    <span className="badge badge-red">EMERGENCY REFERRAL</span>
                  )}
                  {msg.data.safety_status === "injection_blocked" && (
                    <span className="badge badge-red">SAFETY BLOCK</span>
                  )}
                  {msg.data.abstained && msg.data.safety_status === "ok" && (
                    <span className="badge badge-amber">ABSTAINED (NO EVIDENCE)</span>
                  )}
                </div>

                {msg.data.safety_warning && (
                  <div className="alert-warning">{msg.data.safety_warning}</div>
                )}

                <div className="msg-answer">{msg.data.answer}</div>

                {msg.data.citations?.length > 0 && (
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8, color: "#334155" }}>
                      Verified Source Citations ({msg.data.citations.length})
                    </div>
                    <div className="citations-grid">
                      {msg.data.citations.map((cit, cIdx) => (
                        <div key={cit.chunk_id} className="citation-card">
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                            <strong>[{cIdx + 1}] {cit.doc_id} · Page {cit.page_number}</strong>
                            <span className={`badge ${cit.review_status === "approved" ? "badge-green" : "badge-amber"}`}>
                              {cit.review_status}
                            </span>
                          </div>
                          <div>{cit.title}</div>
                          <div style={{ fontSize: 11.5, color: "#64748b" }}>{cit.source_org}</div>
                          <p className="citation-excerpt">{cit.excerpt}</p>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onOpenCitation(cit.doc_id, cit.page_number)}
                          >
                            Open Page {cit.page_number} →
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ fontSize: 11.5, color: "#64748b", borderTop: "1px solid #f1f5f9", paddingTop: 8 }}>
                  {msg.data.disclaimer}
                </div>
              </div>
            )
          )}
        </div>
      )}
    </>
  );
}

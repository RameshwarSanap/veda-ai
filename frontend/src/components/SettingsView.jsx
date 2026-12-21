import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";

export default function SettingsView({ health, onRefreshHealth, onSettingsSaved }) {
  const [form, setForm] = useState({
    default_language: "auto",
    retrieval_mode: "hybrid",
    top_k: 4,
    use_local_llm: true,
    ollama_model: "qwen3.5:4b",
    embedding_model: "",
    approved_only: false,
  });
  const [saving, setSaving] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [reindexMsg, setReindexMsg] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.getSettings()
      .then((data) => setForm(data))
      .catch((err) => setError(err.message));
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setError("");
    try {
      const saved = await api.saveSettings({ ...form, top_k: Number(form.top_k) });
      setForm(saved);
      setMsg("Settings saved locally in SQLite.");
      onSettingsSaved?.(saved);
      onRefreshHealth?.();
    } catch (err) {
      setError(err.message || "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReindex() {
    setReindexing(true);
    setReindexMsg("");
    setError("");
    try {
      const res = await api.reindexEmbeddings();
      setReindexMsg(res.message);
      onRefreshHealth?.();
    } catch (err) {
      setError(err.message || "Embedding reindex failed.");
    } finally {
      setReindexing(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Settings & Offline System Status</h2>
          <p>Configure retrieval defaults, local Ollama model, and inspect offline health metrics.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRefreshHealth}>
          Refresh Status
        </button>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Local Runtime Health</h3>
        {!health ? (
          <div>Checking backend...</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13.5 }}>
            <div>
              <strong>SQLite DB:</strong>{" "}
              <span className={`badge ${health.database_ok ? "badge-green" : "badge-red"}`}>
                {health.database_ok ? "Connected" : "Error"}
              </span>{" "}
              &nbsp; <strong>FTS5 Index:</strong>{" "}
              <span className={`badge ${health.fts5_ok ? "badge-green" : "badge-red"}`}>
                {health.fts5_ok ? "Healthy" : "Error"}
              </span>{" "}
              &nbsp; <strong>Tesseract OCR:</strong>{" "}
              <span className={`badge ${health.tesseract_ok ? "badge-green" : "badge-amber"}`}>
                {health.tesseract_ok ? "Installed" : "Not Installed"}
              </span>
            </div>
            <div>
              <strong>Indexed Knowledge:</strong> {health.document_count} document(s), {health.chunk_count} searchable chunk(s),{" "}
              {health.embedded_chunk_count ?? 0} semantic embedding(s)
            </div>
            <div className="controls-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={reindexing}
                onClick={handleReindex}
              >
                {reindexing ? "Indexing Vectors..." : "Reindex Local Embeddings (Ollama)"}
              </button>
              {reindexMsg && <span style={{ fontSize: 12.5, color: "#0f766e" }}>{reindexMsg}</span>}
            </div>
            <div>
              <strong>Local Ollama LLM:</strong>{" "}
              <span className={`badge ${health.ollama?.model_ready ? "badge-green" : "badge-amber"}`}>
                {health.ollama?.reachable
                  ? health.ollama.model_ready
                    ? `Ready (${health.ollama.configured_model})`
                    : `Running — model '${health.ollama.configured_model}' not pulled`
                  : "Not Running (Extractive Evidence Mode active)"}
              </span>
            </div>
            <div style={{ fontSize: 12.5, color: "#475569" }}>{health.privacy_note}</div>
            {!health.ollama?.model_ready && (
              <div style={{ marginTop: 6 }}>
                <div style={{ fontSize: 12.5, marginBottom: 4, color: "#334155" }}>
                  To enable full local generative answers with Ollama (optional, CPU/iGPU friendly):
                </div>
                <div className="code-block">ollama pull {form.ollama_model}</div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Application Preferences</h3>
        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="form-grid">
            <div className="form-group">
              <label>Default Language</label>
              <select
                value={form.default_language}
                onChange={(e) => setForm({ ...form, default_language: e.target.value })}
              >
                <option value="auto">Auto-Detect</option>
                <option value="en">English</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="mr">Marathi (मराठी)</option>
              </select>
            </div>
            <div className="form-group">
              <label>Retrieval Mode</label>
              <select
                value={form.retrieval_mode}
                onChange={(e) => setForm({ ...form, retrieval_mode: e.target.value })}
              >
                <option value="hybrid">Hybrid (FTS5 BM25 + RRF Vectors when present)</option>
                <option value="keyword">Keyword Only (SQLite FTS5 BM25)</option>
              </select>
            </div>
            <div className="form-group">
              <label>Top-K Passages (1–10)</label>
              <input
                type="number"
                min={1}
                max={10}
                value={form.top_k}
                onChange={(e) => setForm({ ...form, top_k: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Local Ollama Model Tag</label>
              <input
                type="text"
                value={form.ollama_model}
                onChange={(e) => setForm({ ...form, ollama_model: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Embedding Model (optional, e.g. bge-m3)</label>
              <input
                type="text"
                placeholder="Auto-detect"
                value={form.embedding_model || ""}
                onChange={(e) => setForm({ ...form, embedding_model: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 18, fontSize: 13.5 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <input
                type="checkbox"
                checked={form.use_local_llm}
                onChange={(e) => setForm({ ...form, use_local_llm: e.target.checked })}
              />
              Enable Local Ollama LLM generation when available
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <input
                type="checkbox"
                checked={form.approved_only}
                onChange={(e) => setForm({ ...form, approved_only: e.target.checked })}
              />
              Restrict answers to <code>approved</code> documents only
            </label>
          </div>

          <div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
        {msg && <div className="success-banner" style={{ marginTop: 12 }}>{msg}</div>}
        {error && <div className="error-banner" style={{ marginTop: 12 }}>{error}</div>}
      </div>
    </>
  );
}

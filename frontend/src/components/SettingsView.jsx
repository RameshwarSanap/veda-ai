import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";
import EvalView from "./EvalView.jsx";

export default function SettingsView({
  ui,
  uiLang,
  onChangeUiLang,
  theme,
  onToggleTheme,
  health,
  onRefreshHealth,
  onSettingsSaved,
}) {
  const [form, setForm] = useState({
    default_language: "auto",
    retrieval_mode: "hybrid",
    top_k: 4,
    use_local_llm: true,
    ollama_model: "qwen3.5:4b",
    embedding_model: "bge-m3",
    approved_only: false,
  });
  const [saving, setSaving] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [msg, setMsg] = useState("");
  const [reindexMsg, setReindexMsg] = useState("");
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
      setMsg("Preferences saved locally.");
      onSettingsSaved?.(saved);
      onRefreshHealth?.();
    } catch (err) {
      setError(err.message || "Could not save settings.");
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
      setError(err.message || "Reindex failed.");
    } finally {
      setReindexing(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>{ui.settingsHeading}</h2>
          <p>{ui.settingsSub}</p>
        </div>
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <h3 style={{ margin: 0, fontSize: 18 }}>Display & Language</h3>
        <div className="controls-row">
          <div className="lang-pill">
            <button type="button" className={uiLang === "en" ? "active" : ""} onClick={() => onChangeUiLang("en")}>
              English
            </button>
            <button type="button" className={uiLang === "hi" ? "active" : ""} onClick={() => onChangeUiLang("hi")}>
              हिंदी
            </button>
            <button type="button" className={uiLang === "mr" ? "active" : ""} onClick={() => onChangeUiLang("mr")}>
              मराठी
            </button>
          </div>
          <button type="button" className="btn btn-secondary" onClick={onToggleTheme}>
            {theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15.5 }}>
            <input
              type="checkbox"
              checked={form.use_local_llm}
              onChange={(e) => setForm({ ...form, use_local_llm: e.target.checked })}
            />
            Generate clear summarized answers using local AI (falls back safely if offline)
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15.5 }}>
            <input
              type="checkbox"
              checked={form.approved_only}
              onChange={(e) => setForm({ ...form, approved_only: e.target.checked })}
            />
            Show answers only from medically approved documents
          </label>
          <div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : "Save Preferences"}
            </button>
          </div>
        </form>
        {msg && <div className="success-banner">{msg}</div>}
        {error && <div className="error-banner">{error}</div>}
      </div>

      <details className="card">
        <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 16, color: "var(--text-muted)" }}>
          Developer Diagnostics, AI Models & Answer Quality Evaluation
        </summary>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 18 }}>
          {health && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 14.5 }}>
              <div className="meta-bar">
                <span className={`badge ${health.database_ok ? "badge-green" : "badge-red"}`}>
                  Local DB: {health.database_ok ? "OK" : "Error"}
                </span>
                <span className={`badge ${health.fts5_ok ? "badge-green" : "badge-red"}`}>
                  Search Index: {health.fts5_ok ? "OK" : "Error"}
                </span>
                <span className={`badge ${health.tesseract_ok ? "badge-green" : "badge-amber"}`}>
                  OCR: {health.tesseract_ok ? "Installed" : "Missing"}
                </span>
                <span className={`badge ${health.ollama?.model_ready ? "badge-green" : "badge-amber"}`}>
                  Local AI: {health.ollama?.model_ready ? health.ollama.configured_model : "Fallback"}
                </span>
              </div>
              <div>
                Knowledge stats: {health.document_count} doc(s), {health.chunk_count} chunk(s),{" "}
                {health.embedded_chunk_count ?? 0} vector embedding(s)
              </div>
              <div className="controls-row">
                <button type="button" className="btn btn-secondary btn-sm" disabled={reindexing} onClick={handleReindex}>
                  {reindexing ? "Updating..." : "Reindex Local Embeddings"}
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onRefreshHealth}>
                  Refresh Status
                </button>
                {reindexMsg && <span style={{ fontSize: 13.5, color: "var(--primary)" }}>{reindexMsg}</span>}
              </div>
            </div>
          )}

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 16 }}>
            <EvalView />
          </div>
        </div>
      </details>
    </>
  );
}

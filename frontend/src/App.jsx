import React, { useEffect, useState } from "react";
import { api } from "./services/api.js";
import ChatView from "./components/ChatView.jsx";
import SearchView from "./components/SearchView.jsx";
import KnowledgeView from "./components/KnowledgeView.jsx";
import EvalView from "./components/EvalView.jsx";
import SettingsView from "./components/SettingsView.jsx";

export default function App() {
  const [tab, setTab] = useState("chat");
  const [health, setHealth] = useState(null);
  const [categories, setCategories] = useState([]);
  const [settings, setSettings] = useState(null);
  const [viewerTarget, setViewerTarget] = useState(null);

  async function refreshHealth() {
    try {
      const data = await api.getHealth();
      setHealth(data);
    } catch {
      setHealth(null);
    }
  }

  async function refreshCategories() {
    try {
      const cats = await api.getCategories();
      setCategories(cats);
    } catch {
      setCategories([]);
    }
  }

  useEffect(() => {
    refreshHealth();
    refreshCategories();
    api.getSettings().then(setSettings).catch(() => {});
  }, []);

  function openCitation(docId, pageNumber) {
    setViewerTarget({ docId, pageNumber });
    setTab("knowledge");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">V</div>
          <div>
            <h1>VEDA AI</h1>
            <p>Beyond Connectivity</p>
          </div>
        </div>

        <nav className="nav-list" aria-label="Primary navigation">
          <button
            type="button"
            className={`nav-btn ${tab === "chat" ? "active" : ""}`}
            onClick={() => setTab("chat")}
          >
            Chat Assistant
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === "search" ? "active" : ""}`}
            onClick={() => setTab("search")}
          >
            Search & Browse
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === "knowledge" ? "active" : ""}`}
            onClick={() => setTab("knowledge")}
          >
            Knowledge Base
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === "eval" ? "active" : ""}`}
            onClick={() => setTab("eval")}
          >
            Evaluation
          </button>
          <button
            type="button"
            className={`nav-btn ${tab === "settings" ? "active" : ""}`}
            onClick={() => setTab("settings")}
          >
            Settings & Status
          </button>
        </nav>

        <div className="sidebar-status">
          <div className="status-row">
            <span>
              <span className={`dot ${health?.database_ok ? "green" : "red"}`} />
              Offline Backend
            </span>
            <strong>{health?.database_ok ? "Local OK" : "Offline"}</strong>
          </div>
          <div className="status-row">
            <span>
              <span className={`dot ${health?.fts5_ok ? "green" : "amber"}`} />
              SQLite FTS5
            </span>
            <strong>{health ? `${health.document_count} docs` : "—"}</strong>
          </div>
          <div className="status-row">
            <span>
              <span className={`dot ${health?.ollama?.model_ready ? "green" : "amber"}`} />
              Local LLM
            </span>
            <strong>{health?.ollama?.model_ready ? "Ollama" : "Extractive"}</strong>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <div className="disclaimer-bar">
          <strong>Educational Prototype:</strong> VEDA AI provides reference-based healthcare knowledge only — not
          diagnosis, prescriptions, or a substitute for qualified doctors. Current seed records are labeled{" "}
          <code>demo_unverified</code> until replaced with reviewed official MoHFW/NHM/WHO documents.
        </div>

        <main className="content">
          {tab === "chat" && (
            <ChatView
              categories={categories}
              defaultSettings={settings}
              onOpenCitation={openCitation}
            />
          )}
          {tab === "search" && (
            <SearchView categories={categories} onOpenCitation={openCitation} />
          )}
          {tab === "knowledge" && (
            <KnowledgeView
              categories={categories}
              selectedTarget={viewerTarget}
              onClearTarget={() => setViewerTarget(null)}
              onDocumentsChanged={() => {
                refreshHealth();
                refreshCategories();
              }}
            />
          )}
          {tab === "eval" && <EvalView />}
          {tab === "settings" && (
            <SettingsView
              health={health}
              onRefreshHealth={refreshHealth}
              onSettingsSaved={setSettings}
            />
          )}
        </main>
      </div>
    </div>
  );
}

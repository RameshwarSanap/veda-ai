import React, { useEffect, useMemo, useState } from "react";
import { api } from "./services/api.js";
import { getUi } from "./i18n/strings.js";
import OverviewView from "./components/OverviewView.jsx";
import ChatView from "./components/ChatView.jsx";
import HealthLibraryView from "./components/HealthLibraryView.jsx";
import SavedView from "./components/SavedView.jsx";
import EmergencyView from "./components/EmergencyView.jsx";
import WorkerSettingsView from "./components/WorkerSettingsView.jsx";
import AdminPanel from "./components/AdminPanel.jsx";

const SAVED_KEY = "veda_saved_guidance_v1";
const THEME_KEY = "veda_theme_v1";
const LANG_KEY = "veda_ui_lang_v1";

export default function App() {
  const [role, setRole] = useState("worker"); // 'worker' | 'admin'
  const [workerTab, setWorkerTab] = useState("assistant");
  const [adminTab, setAdminTab] = useState("ingest");
  const [uiLang, setUiLang] = useState(() => localStorage.getItem(LANG_KEY) || "en");
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || "light");
  const [health, setHealth] = useState(null);
  const [categories, setCategories] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [settings, setSettings] = useState(null);
  const [viewerTarget, setViewerTarget] = useState(null);
  const [pendingPrompt, setPendingPrompt] = useState(null);
  const [savedItems, setSavedItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    } catch {
      return [];
    }
  });

  const ui = useMemo(() => getUi(uiLang), [uiLang]);
  const savedIds = useMemo(() => new Set(savedItems.map((i) => i.query)), [savedItems]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(LANG_KEY, uiLang);
  }, [uiLang]);

  useEffect(() => {
    localStorage.setItem(SAVED_KEY, JSON.stringify(savedItems));
  }, [savedItems]);

  function refreshAll() {
    api.getHealth().then(setHealth).catch(() => setHealth(null));
    api.getCategories().then(setCategories).catch(() => setCategories([]));
    api.getDocuments().then(setDocuments).catch(() => setDocuments([]));
  }

  useEffect(() => {
    refreshAll();
    api.getSettings().then(setSettings).catch(() => {});
  }, []);

  function openCitation(docId, pageNumber) {
    setViewerTarget({ docId, pageNumber });
    setRole("worker");
    setWorkerTab("library");
  }

  function handleSaveGuidance(chatData) {
    if (!chatData?.query) return;
    setSavedItems((prev) => {
      if (prev.some((i) => i.query === chatData.query)) {
        return prev.filter((i) => i.query !== chatData.query);
      }
      return [
        {
          query: chatData.query,
          answer: chatData.answer,
          citations: chatData.citations || [],
          savedAt: new Date().toISOString(),
        },
        ...prev,
      ];
    });
  }

  function handleQuickAsk(text, category) {
    setPendingPrompt({ text, category });
    setRole("worker");
    setWorkerTab("assistant");
  }

  const workerNav = [
    { id: "overview", label: ui.nav.overview },
    { id: "assistant", label: ui.nav.assistant },
    { id: "library", label: ui.nav.library },
    { id: "saved", label: ui.nav.saved },
    { id: "emergency", label: ui.nav.emergency },
    { id: "settings", label: ui.nav.settings },
  ];

  const adminNav = [
    { id: "ingest", label: "Document Ingestion" },
    { id: "kb", label: "Knowledge Base" },
    { id: "review", label: "Medical Review" },
    { id: "eval", label: "AI Evaluation" },
    { id: "models", label: "Model Configuration" },
    { id: "logs", label: "System Logs" },
    { id: "packages", label: "Offline Packages" },
  ];

  const activeNav = role === "admin" ? adminNav : workerNav;
  const activeTabId = role === "admin" ? adminTab : workerTab;
  const activeTitle = activeNav.find((n) => n.id === activeTabId)?.label || "VEDA AI";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">V</div>
          <div>
            <h1>VEDA AI</h1>
            <p>{role === "admin" ? "Admin / Reviewer" : ui.brandSub}</p>
          </div>
        </div>

        <nav className="nav-list" aria-label="Primary navigation">
          {activeNav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${activeTabId === item.id ? "active" : ""}`}
              onClick={() => (role === "admin" ? setAdminTab(item.id) : setWorkerTab(item.id))}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
          <button
            type="button"
            className="nav-btn"
            style={{ background: "rgba(255,255,255,0.12)", justifyContent: "center", fontWeight: 600 }}
            onClick={() => setRole((r) => (r === "admin" ? "worker" : "admin"))}
          >
            {role === "admin" ? "← Healthcare Worker View" : "Admin / Reviewer Panel →"}
          </button>

          <div className="sidebar-status" style={{ marginTop: 0 }}>
            <div className="status-line">
              <span className={`dot ${health?.database_ok ? "green" : "amber"}`} />
              <span>{health?.database_ok ? ui.offlineActive : ui.offlineDown}</span>
            </div>
            <div className="status-sub">{ui.offlineSub}</div>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <h2 className="topbar-title">
            {role === "admin" ? `Admin · ${activeTitle}` : activeTitle}
          </h2>
          <div className="topbar-actions">
            {role === "worker" && (
              <div className="lang-pill" role="group" aria-label="Language switcher">
                <button type="button" className={uiLang === "en" ? "active" : ""} onClick={() => setUiLang("en")}>
                  English
                </button>
                <button type="button" className={uiLang === "hi" ? "active" : ""} onClick={() => setUiLang("hi")}>
                  हिंदी
                </button>
                <button type="button" className={uiLang === "mr" ? "active" : ""} onClick={() => setUiLang("mr")}>
                  मराठी
                </button>
              </div>
            )}
            <button
              type="button"
              className="theme-btn"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              aria-label="Toggle light or dark theme"
            >
              {theme === "dark" ? "Light" : "Dark"}
            </button>
          </div>
        </header>

        <main className="content">
          {role === "admin" ? (
            <AdminPanel
              adminTab={adminTab}
              categories={categories}
              health={health}
              onRefreshAll={refreshAll}
              onSettingsSaved={setSettings}
            />
          ) : (
            <>
              {workerTab === "overview" && (
                <OverviewView
                  ui={ui}
                  health={health}
                  documents={documents}
                  savedCount={savedItems.length}
                  onNavigate={setWorkerTab}
                  onQuickAsk={handleQuickAsk}
                />
              )}
              {workerTab === "assistant" && (
                <ChatView
                  ui={ui}
                  uiLang={uiLang}
                  defaultSettings={settings}
                  pendingPrompt={pendingPrompt}
                  onClearPendingPrompt={() => setPendingPrompt(null)}
                  onOpenCitation={openCitation}
                  onSaveGuidance={handleSaveGuidance}
                  savedIds={savedIds}
                />
              )}
              {workerTab === "library" && (
                <HealthLibraryView
                  ui={ui}
                  categories={categories}
                  selectedTarget={viewerTarget}
                  onClearTarget={() => setViewerTarget(null)}
                />
              )}
              {workerTab === "saved" && (
                <SavedView
                  ui={ui}
                  savedItems={savedItems}
                  onRemove={(q) => setSavedItems((prev) => prev.filter((i) => i.query !== q))}
                  onOpenCitation={openCitation}
                />
              )}
              {workerTab === "emergency" && <EmergencyView ui={ui} uiLang={uiLang} />}
              {workerTab === "settings" && (
                <WorkerSettingsView
                  ui={ui}
                  uiLang={uiLang}
                  onChangeUiLang={setUiLang}
                  theme={theme}
                  onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
                  onSwitchToAdmin={() => setRole("admin")}
                />
              )}
            </>
          )}
        </main>

        <footer className="footer-disclaimer">{ui.disclaimerShort}</footer>
      </div>
    </div>
  );
}

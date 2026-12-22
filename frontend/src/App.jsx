import React, { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./services/api.js";
import { getUi } from "./i18n/strings.js";
import Sidebar from "./components/Sidebar.jsx";
import TopBar from "./components/TopBar.jsx";
import ChatWorkspace from "./components/ChatWorkspace.jsx";
import HealthLibraryView from "./components/HealthLibraryView.jsx";
import SavedView from "./components/SavedView.jsx";
import EmergencyView from "./components/EmergencyView.jsx";
import WorkerSettingsView from "./components/WorkerSettingsView.jsx";
import AdminPanel from "./components/AdminPanel.jsx";
import SourcePreviewModal from "./components/SourcePreviewModal.jsx";
import { ToastProvider, useToast } from "./components/ToastProvider.jsx";

const SAVED_KEY = "veda_saved_guidance_v1";
const THEME_KEY = "veda_theme_mode_v3"; // 'dark' | 'light' | 'system'
const LANG_KEY = "veda_ui_lang_v1";
const SIDEBAR_KEY = "veda_sidebar_collapsed_v3";

function VedaAppInner() {
  const { showToast } = useToast();
  const [role, setRole] = useState("worker"); // 'worker' | 'admin'
  const [activeView, setActiveView] = useState("chat"); // 'chat' | 'library' | 'saved' | 'emergency' | 'settings'
  const [adminTab, setAdminTab] = useState("kb");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem(SIDEBAR_KEY) === "true"
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  const [uiLang, setUiLang] = useState(() => localStorage.getItem(LANG_KEY) || "en");
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem(THEME_KEY) || "dark");

  const [health, setHealth] = useState(null);
  const [backendOffline, setBackendOffline] = useState(false);
  const [categories, setCategories] = useState([]);
  const [settings, setSettings] = useState(null);
  const [selectedModel, setSelectedModel] = useState("qwen3.5:4b");

  // Persistent conversations
  const [conversations, setConversations] = useState([]);
  const [convSearch, setConvSearch] = useState("");
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);

  // Citation modal + Health Library jump
  const [previewTarget, setPreviewTarget] = useState(null);
  const [libraryTarget, setLibraryTarget] = useState(null);

  const [savedItems, setSavedItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    } catch {
      return [];
    }
  });

  const ui = useMemo(() => getUi(uiLang), [uiLang]);
  const savedIds = useMemo(() => new Set(savedItems.map((i) => i.query)), [savedItems]);

  // Resolve Dark / Light / System theme
  useEffect(() => {
    localStorage.setItem(THEME_KEY, themeMode);
    const apply = () => {
      const resolved =
        themeMode === "system"
          ? window.matchMedia?.("(prefers-color-scheme: light)").matches
            ? "light"
            : "dark"
          : themeMode;
      document.documentElement.setAttribute("data-theme", resolved);
    };
    apply();
    if (themeMode === "system" && window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      mq.addEventListener?.("change", apply);
      return () => mq.removeEventListener?.("change", apply);
    }
  }, [themeMode]);

  useEffect(() => {
    localStorage.setItem(LANG_KEY, uiLang);
  }, [uiLang]);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  useEffect(() => {
    localStorage.setItem(SAVED_KEY, JSON.stringify(savedItems));
  }, [savedItems]);

  const refreshConversations = useCallback(async (q = "") => {
    try {
      const list = await api.listConversations(q);
      setConversations(list);
    } catch {
      setConversations([]);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const h = await api.getHealth();
      setHealth(h);
      setBackendOffline(false);
    } catch {
      setHealth(null);
      setBackendOffline(true);
    }
    api.getCategories().then(setCategories).catch(() => setCategories([]));
    refreshConversations(convSearch);
  }, [convSearch, refreshConversations]);

  useEffect(() => {
    refreshAll();
    api
      .getSettings()
      .then((s) => {
        setSettings(s);
        if (s?.ollama_model) setSelectedModel(s.ollama_model);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => refreshConversations(convSearch), 180);
    return () => clearTimeout(timer);
  }, [convSearch, refreshConversations]);

  // Global keyboard shortcuts (Ctrl+B sidebar, Ctrl+K new chat)
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarCollapsed((c) => !c);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleNewChat() {
    setRole("worker");
    setActiveView("chat");
    setActiveConvId(null);
    setMessages([]);
  }

  async function handleSelectConversation(convId) {
    try {
      const detail = await api.getConversation(convId);
      setRole("worker");
      setActiveView("chat");
      setActiveConvId(detail.conv_id);
      setMessages(
        (detail.messages || []).map((m) => ({
          id: `db-${m.id}`,
          role: m.role,
          content: m.content,
          citations: m.citations || [],
          safety_status: m.safety_status,
          safety_warning: m.safety_warning,
          disclaimer: m.disclaimer,
          detected_language: m.detected_language,
          engine: m.engine,
          latency_ms: m.latency_ms,
          abstained: m.abstained,
        }))
      );
    } catch (err) {
      showToast(err.message || "Could not load conversation.", "error");
    }
  }

  async function handleEnsureConversation(title) {
    const created = await api.createConversation({
      title,
      language: uiLang,
      model_tag: selectedModel,
    });
    setActiveConvId(created.conv_id);
    setConversations((prev) => [created, ...prev]);
    return created;
  }

  async function handleRenameConversation(convId, title) {
    try {
      await api.updateConversation(convId, { title });
      showToast("Conversation renamed.");
      refreshConversations(convSearch);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function handleTogglePinConversation(convId, pinned) {
    try {
      await api.updateConversation(convId, { is_pinned: pinned });
      showToast(pinned ? "Pinned conversation." : "Unpinned conversation.");
      refreshConversations(convSearch);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  async function handleDeleteConversation(convId) {
    try {
      await api.deleteConversation(convId);
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
      showToast("Conversation deleted.");
      refreshConversations(convSearch);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  function handleSaveGuidance(chatData) {
    if (!chatData?.query) return;
    setSavedItems((prev) => {
      const exists = prev.some((i) => i.query === chatData.query);
      showToast(exists ? "Removed from Saved guidance." : "Saved offline.");
      if (exists) return prev.filter((i) => i.query !== chatData.query);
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

  // Distinct local-first status states
  const statusInfo = useMemo(() => {
    if (backendOffline) {
      return {
        dot: "red",
        short: "Backend offline",
        pillClass: "err",
        label: "Local VEDA AI backend is unreachable. Start Start_VEDA.bat.",
      };
    }
    if (!health) {
      return {
        dot: "amber",
        short: "Starting…",
        pillClass: "warn",
        label: "Checking local offline services…",
      };
    }
    if (!health.database_ok) {
      return {
        dot: "red",
        short: "KB unavailable",
        pillClass: "err",
        label: "Local healthcare knowledge base is unavailable.",
      };
    }
    if (!health.ollama?.reachable) {
      return {
        dot: "amber",
        short: "Extractive mode",
        pillClass: "warn",
        label: "Local AI model unavailable — answering directly from local citations.",
      };
    }
    return {
      dot: "green",
      short: "Offline ready",
      pillClass: "",
      label: "All local components ready — works without internet.",
    };
  }, [backendOffline, health]);

  // Real local model options populated from Ollama
  const availableModels = useMemo(() => {
    const list = [];
    const ollamaModels = health?.ollama?.available_models || [];
    for (const m of ollamaModels) {
      if (m.toLowerCase().includes("bge-m3") || m.toLowerCase().includes("embed")) continue;
      list.push({ value: m, label: m });
    }
    if (list.length === 0) {
      list.push({ value: settings?.ollama_model || "qwen3.5:4b", label: "Local AI" });
    }
    list.push({ value: "extractive", label: "Extractive (Fast)" });
    return list;
  }, [health, settings]);

  const activeConv = conversations.find((c) => c.conv_id === activeConvId);
  const breadcrumb =
    role === "admin"
      ? `Admin · ${adminTab}`
      : activeView === "chat"
      ? activeConv?.title || "New conversation"
      : ui.nav[activeView] || activeView;

  function handleSidebarToggle() {
    if (window.innerWidth <= 900) {
      setMobileOpen((o) => !o);
    } else {
      setSidebarCollapsed((c) => !c);
    }
  }

  function cycleTheme() {
    setThemeMode((m) => (m === "dark" ? "light" : m === "light" ? "system" : "dark"));
  }

  return (
    <div className="veda-shell">
      <Sidebar
        role={role}
        activeView={activeView}
        adminTab={adminTab}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        conversations={conversations}
        activeConvId={activeConvId}
        convSearch={convSearch}
        onConvSearchChange={setConvSearch}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        onRenameConversation={handleRenameConversation}
        onTogglePinConversation={handleTogglePinConversation}
        onDeleteConversation={handleDeleteConversation}
        onNavigate={(v) => {
          setRole("worker");
          setActiveView(v);
        }}
        onSelectAdminTab={(t) => {
          setRole("admin");
          setAdminTab(t);
        }}
        onToggleRole={(nextRole) => {
          setRole(nextRole);
          if (nextRole === "worker") setActiveView("chat");
        }}
        statusInfo={statusInfo}
        ui={ui}
      />

      <div className="veda-main">
        {role === "worker" && activeView === "chat" && (
          <div className="ambient-layer" aria-hidden="true">
            <div className="ambient-orb one" />
            <div className="ambient-orb two" />
          </div>
        )}

        <TopBar
          breadcrumb={breadcrumb}
          statusInfo={statusInfo}
          uiLang={uiLang}
          onChangeUiLang={setUiLang}
          themeMode={themeMode}
          onCycleTheme={cycleTheme}
          onToggleSidebar={handleSidebarToggle}
          onNewChat={handleNewChat}
          showNewChat={role === "worker"}
        />

        {role === "admin" ? (
          <div className="page-scroll">
            <div className="page-inner">
              <AdminPanel
                adminTab={adminTab}
                categories={categories}
                health={health}
                onRefreshAll={refreshAll}
                onSettingsSaved={setSettings}
              />
            </div>
          </div>
        ) : activeView === "chat" ? (
          <ChatWorkspace
            ui={ui}
            uiLang={uiLang}
            messages={messages}
            onMessagesChange={setMessages}
            activeConvId={activeConvId}
            onEnsureConversation={handleEnsureConversation}
            onConversationUpdated={() => refreshConversations(convSearch)}
            availableModels={availableModels}
            selectedModel={selectedModel}
            onSelectModel={setSelectedModel}
            defaultSettings={settings}
            onOpenSource={(t) => setPreviewTarget(t)}
            onSaveGuidance={handleSaveGuidance}
            savedIds={savedIds}
            onAttachmentUploaded={refreshAll}
          />
        ) : (
          <div className="page-scroll">
            <div className="page-inner">
              {activeView === "library" && (
                <HealthLibraryView
                  ui={ui}
                  categories={categories}
                  selectedTarget={libraryTarget}
                  onClearTarget={() => setLibraryTarget(null)}
                />
              )}
              {activeView === "saved" && (
                <SavedView
                  ui={ui}
                  savedItems={savedItems}
                  onRemove={(q) => {
                    setSavedItems((prev) => prev.filter((i) => i.query !== q));
                    showToast("Removed from Saved guidance.");
                  }}
                  onOpenCitation={(docId, pageNumber) =>
                    setPreviewTarget({ docId, pageNumber })
                  }
                />
              )}
              {activeView === "emergency" && <EmergencyView ui={ui} uiLang={uiLang} />}
              {activeView === "settings" && (
                <WorkerSettingsView
                  ui={ui}
                  uiLang={uiLang}
                  onChangeUiLang={setUiLang}
                  theme={themeMode}
                  onToggleTheme={cycleTheme}
                  onSwitchToAdmin={() => setRole("admin")}
                />
              )}
            </div>
          </div>
        )}
      </div>

      <SourcePreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
        onOpenFullLibrary={(docId, pageNumber) => {
          setLibraryTarget({ docId, pageNumber });
          setRole("worker");
          setActiveView("library");
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <VedaAppInner />
    </ToastProvider>
  );
}

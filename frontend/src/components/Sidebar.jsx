import React, { useState } from "react";
import {
  Plus,
  Search,
  BookOpen,
  Bookmark,
  ShieldAlert,
  Database,
  Settings,
  Pin,
  Pencil,
  Trash2,
  Check,
  X,
  ArrowLeft,
  FileUp,
  ClipboardCheck,
  BarChart3,
  Cpu,
  ScrollText,
  Package,
} from "lucide-react";

export default function Sidebar({
  role,
  activeView,
  adminTab,
  collapsed,
  mobileOpen,
  onCloseMobile,
  conversations,
  activeConvId,
  convSearch,
  onConvSearchChange,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onTogglePinConversation,
  onDeleteConversation,
  onNavigate,
  onSelectAdminTab,
  onToggleRole,
  statusInfo,
  ui,
}) {
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");

  const pinned = conversations.filter((c) => c.is_pinned);
  const recent = conversations.filter((c) => !c.is_pinned);

  function startRename(conv, e) {
    e.stopPropagation();
    setEditingId(conv.conv_id);
    setEditTitle(conv.title);
  }

  function submitRename(convId) {
    if (editTitle.trim()) {
      onRenameConversation(convId, editTitle.trim());
    }
    setEditingId(null);
  }

  function confirmDelete(conv, e) {
    e.stopPropagation();
    if (window.confirm(`Delete conversation "${conv.title}"?`)) {
      onDeleteConversation(conv.conv_id);
    }
  }

  const workerNav = [
    { id: "library", label: ui.nav.library, icon: BookOpen },
    { id: "saved", label: ui.nav.saved, icon: Bookmark },
    { id: "emergency", label: ui.nav.emergency, icon: ShieldAlert },
    { id: "settings", label: ui.nav.settings, icon: Settings },
  ];

  const adminNav = [
    { id: "kb", label: "Knowledge base", icon: Database },
    { id: "ingest", label: "Document ingestion", icon: FileUp },
    { id: "review", label: "Medical review", icon: ClipboardCheck },
    { id: "eval", label: "AI evaluation", icon: BarChart3 },
    { id: "models", label: "Model management", icon: Cpu },
    { id: "logs", label: "System logs", icon: ScrollText },
    { id: "packages", label: "Offline packages", icon: Package },
  ];

  return (
    <>
      <div className={`mobile-backdrop ${mobileOpen ? "open" : ""}`} onClick={onCloseMobile} />
      <aside
        className={`veda-sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}
        aria-label="Sidebar navigation"
      >
        {/* Brand */}
        <div className="sidebar-brand">
          <div className="veda-badge-logo" aria-hidden="true">V</div>
          {!collapsed && (
            <div className="brand-meta">
              <h1>VEDA AI</h1>
              <p>{role === "admin" ? "Admin workspace" : ui.brandSub}</p>
            </div>
          )}
        </div>

        {/* Role-specific navigation */}
        {role === "worker" ? (
          <>
            <button
              type="button"
              className="sidebar-new-btn"
              onClick={() => {
                onNewChat();
                onCloseMobile();
              }}
              title="New chat (Ctrl+K)"
            >
              <Plus size={18} />
              {!collapsed && <span>New chat</span>}
            </button>

            {!collapsed && (
              <div className="sidebar-search">
                <Search size={14} color="var(--text-subtle)" />
                <input
                  type="text"
                  placeholder="Search chats..."
                  value={convSearch}
                  onChange={(e) => onConvSearchChange(e.target.value)}
                  aria-label="Search conversations"
                />
              </div>
            )}

            <nav className="sidebar-nav">
              {workerNav.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`snav-item ${activeView === id ? "active" : ""}`}
                  onClick={() => {
                    onNavigate(id);
                    onCloseMobile();
                  }}
                  title={collapsed ? label : undefined}
                >
                  <Icon size={18} />
                  {!collapsed && <span>{label}</span>}
                </button>
              ))}
              <button
                type="button"
                className="snav-item"
                onClick={() => {
                  onToggleRole("admin");
                  onCloseMobile();
                }}
                title={collapsed ? "Knowledge base & Admin" : undefined}
              >
                <Database size={18} />
                {!collapsed && <span>Knowledge base</span>}
              </button>
            </nav>

            {!collapsed && (
              <div className="conv-list">
                {pinned.length > 0 && (
                  <>
                    <div className="sidebar-section-label">Pinned</div>
                    {pinned.map((conv) => (
                      <ConversationRow
                        key={conv.conv_id}
                        conv={conv}
                        active={conv.conv_id === activeConvId && activeView === "chat"}
                        editing={editingId === conv.conv_id}
                        editTitle={editTitle}
                        onEditTitleChange={setEditTitle}
                        onSelect={() => {
                          onSelectConversation(conv.conv_id);
                          onCloseMobile();
                        }}
                        onStartRename={(e) => startRename(conv, e)}
                        onSubmitRename={() => submitRename(conv.conv_id)}
                        onCancelRename={() => setEditingId(null)}
                        onTogglePin={(e) => {
                          e.stopPropagation();
                          onTogglePinConversation(conv.conv_id, !conv.is_pinned);
                        }}
                        onDelete={(e) => confirmDelete(conv, e)}
                      />
                    ))}
                  </>
                )}

                <div className="sidebar-section-label">Recent conversations</div>
                {recent.length === 0 && pinned.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: "var(--text-subtle)", padding: "4px 10px" }}>
                    No conversations yet
                  </div>
                ) : (
                  recent.map((conv) => (
                    <ConversationRow
                      key={conv.conv_id}
                      conv={conv}
                      active={conv.conv_id === activeConvId && activeView === "chat"}
                      editing={editingId === conv.conv_id}
                      editTitle={editTitle}
                      onEditTitleChange={setEditTitle}
                      onSelect={() => {
                        onSelectConversation(conv.conv_id);
                        onCloseMobile();
                      }}
                      onStartRename={(e) => startRename(conv, e)}
                      onSubmitRename={() => submitRename(conv.conv_id)}
                      onCancelRename={() => setEditingId(null)}
                      onTogglePin={(e) => {
                        e.stopPropagation();
                        onTogglePinConversation(conv.conv_id, !conv.is_pinned);
                      }}
                      onDelete={(e) => confirmDelete(conv, e)}
                    />
                  ))
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              className="sidebar-new-btn"
              onClick={() => {
                onToggleRole("worker");
                onCloseMobile();
              }}
            >
              <ArrowLeft size={17} />
              {!collapsed && <span>Back to chat</span>}
            </button>
            <nav className="sidebar-nav" style={{ marginTop: 6 }}>
              {adminNav.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`snav-item ${adminTab === id ? "active" : ""}`}
                  onClick={() => {
                    onSelectAdminTab(id);
                    onCloseMobile();
                  }}
                  title={collapsed ? label : undefined}
                >
                  <Icon size={18} />
                  {!collapsed && <span>{label}</span>}
                </button>
              ))}
            </nav>
          </>
        )}

        {/* Footer Status & Profile */}
        <div className="sidebar-footer">
          <div className="offline-line" title={statusInfo.label}>
            <span className={`status-dot ${statusInfo.dot}`} />
            {!collapsed && <span>{statusInfo.short}</span>}
          </div>
          {!collapsed && (
            <button
              type="button"
              className="profile-chip"
              onClick={() => {
                onToggleRole(role === "admin" ? "worker" : "admin");
                onCloseMobile();
              }}
              title="Switch workspace role"
            >
              <div className="profile-avatar">{role === "admin" ? "A" : "H"}</div>
              <div className="profile-meta">
                <strong>{role === "admin" ? "Administrator" : "Healthcare worker"}</strong>
                <span>Local workspace</span>
              </div>
            </button>
          )}
        </div>
      </aside>
    </>
  );
}

function ConversationRow({
  conv,
  active,
  editing,
  editTitle,
  onEditTitleChange,
  onSelect,
  onStartRename,
  onSubmitRename,
  onCancelRename,
  onTogglePin,
  onDelete,
}) {
  if (editing) {
    return (
      <div className="conv-row active" style={{ padding: "4px 6px" }}>
        <input
          type="text"
          value={editTitle}
          onChange={(e) => onEditTitleChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onSubmitRename();
            if (e.key === "Escape") onCancelRename();
          }}
          autoFocus
          style={{ flex: 1, minWidth: 0, padding: "4px 7px", fontSize: 13 }}
        />
        <button type="button" className="icon-btn" onClick={onSubmitRename} aria-label="Save title">
          <Check size={14} />
        </button>
        <button type="button" className="icon-btn" onClick={onCancelRename} aria-label="Cancel rename">
          <X size={14} />
        </button>
      </div>
    );
  }

  return (
    <div className={`conv-row ${active ? "active" : ""}`}>
      <button type="button" className="conv-title-btn" onClick={onSelect} title={conv.title}>
        {conv.is_pinned && <Pin size={12} color="var(--accent)" style={{ flexShrink: 0 }} />}
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{conv.title}</span>
      </button>
      <div className="conv-actions">
        <button
          type="button"
          className="icon-btn"
          onClick={onTogglePin}
          title={conv.is_pinned ? "Unpin" : "Pin"}
          aria-label={conv.is_pinned ? "Unpin conversation" : "Pin conversation"}
        >
          <Pin size={13} />
        </button>
        <button type="button" className="icon-btn" onClick={onStartRename} title="Rename" aria-label="Rename conversation">
          <Pencil size={13} />
        </button>
        <button type="button" className="icon-btn" onClick={onDelete} title="Delete" aria-label="Delete conversation">
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}

import React from "react";
import { PanelLeft, Plus, Sun, Moon, Monitor } from "lucide-react";

export default function TopBar({
  breadcrumb,
  statusInfo,
  uiLang,
  onChangeUiLang,
  themeMode,
  onCycleTheme,
  onToggleSidebar,
  onNewChat,
  showNewChat,
}) {
  const ThemeIcon = themeMode === "light" ? Sun : themeMode === "system" ? Monitor : Moon;

  return (
    <header className="veda-topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="icon-btn lg"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar (Ctrl+B)"
          title="Toggle sidebar (Ctrl+B)"
        >
          <PanelLeft size={19} />
        </button>
        <div className="topbar-crumb">
          <strong>VEDA AI</strong> / {breadcrumb}
        </div>
      </div>

      <div className="topbar-right">
        <div className={`status-pill ${statusInfo.pillClass}`} title={statusInfo.label}>
          <span className={`status-dot ${statusInfo.dot}`} />
          <span>{statusInfo.short}</span>
        </div>

        <select
          className="mini-select"
          aria-label="Select language"
          value={uiLang}
          onChange={(e) => onChangeUiLang(e.target.value)}
        >
          <option value="en">EN</option>
          <option value="hi">हिंदी</option>
          <option value="mr">मराठी</option>
        </select>

        <button
          type="button"
          className="icon-btn lg"
          onClick={onCycleTheme}
          title={`Theme: ${themeMode} (click to switch)`}
          aria-label={`Theme mode: ${themeMode}`}
        >
          <ThemeIcon size={17} />
        </button>

        {showNewChat && (
          <button
            type="button"
            className="icon-btn lg"
            onClick={onNewChat}
            title="New chat (Ctrl+K)"
            aria-label="Start new chat"
          >
            <Plus size={19} />
          </button>
        )}
      </div>
    </header>
  );
}

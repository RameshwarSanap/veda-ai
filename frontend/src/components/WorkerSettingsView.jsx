import React from "react";

/**
 * Simplified Settings view for Healthcare Workers (zero technical jargon).
 */
export default function WorkerSettingsView({
  ui,
  uiLang,
  onChangeUiLang,
  theme,
  onToggleTheme,
  onSwitchToAdmin,
}) {
  return (
    <>
      <div className="page-header">
        <div>
          <h2>{ui.settingsHeading}</h2>
          <p>{ui.settingsSub}</p>
        </div>
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div>
          <h3 style={{ margin: "0 0 10px", fontSize: 18 }}>Language</h3>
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
        </div>

        <div>
          <h3 style={{ margin: "0 0 10px", fontSize: 18 }}>Reading Theme</h3>
          <button type="button" className="btn btn-secondary" onClick={onToggleTheme}>
            {theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
          </button>
        </div>
      </div>

      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
        <div>
          <h3 style={{ margin: "0 0 4px", fontSize: 18 }}>Administrator / Reviewer Panel</h3>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: 14.5 }}>
            Document upload, medical approval, AI evaluation, model configuration, system logs, and offline knowledge packages.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onSwitchToAdmin}>
          Open Administrator Panel →
        </button>
      </div>
    </>
  );
}

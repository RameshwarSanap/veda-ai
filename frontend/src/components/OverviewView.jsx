import React from "react";

export default function OverviewView({ ui, health, documents, savedCount, onNavigate, onQuickAsk }) {
  const activeCount = documents.length;
  const approvedCount = documents.filter((d) => d.review_status === "approved").length;
  const demoCount = documents.filter((d) => d.review_status === "demo_unverified").length;

  return (
    <>
      <div className="page-header">
        <div>
          <h2>{ui.overviewHeading}</h2>
          <p>{ui.overviewSub}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => onNavigate("assistant")}>
          {ui.nav.assistant} →
        </button>
      </div>

      {demoCount > 0 && (
        <div className="alert-warning">
          <strong>{ui.demoNoticeLead}</strong> {demoCount} {ui.demoNoticeBody}
        </div>
      )}

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">{ui.statLocalGuides}</span>
          <span className="stat-value">{activeCount}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">{ui.statApprovedGuides}</span>
          <span className="stat-value" style={{ color: approvedCount > 0 ? "var(--ok-text)" : "var(--warn-text)" }}>
            {approvedCount}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">{ui.statSaved}</span>
          <span className="stat-value">{savedCount}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">{ui.statConnection}</span>
          <span className="stat-value" style={{ fontSize: 22 }}>
            {health?.database_ok ? ui.offlineReady : ui.starting}
          </span>
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 14px", fontSize: 19 }}>{ui.quickTopicsTitle}</h3>
        <div className="quick-grid">
          {ui.quickTopics.map((topic) => (
            <button
              key={topic.key}
              type="button"
              className="quick-card"
              onClick={() => onQuickAsk(topic.q, topic.key)}
            >
              <span className="quick-plus">+</span>
              <span>{topic.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="citations-grid">
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <strong style={{ fontSize: 17, color: "var(--primary)" }}>{ui.nav.library}</strong>
          <p style={{ margin: 0, color: "var(--text-muted)" }}>{ui.libraryCardDesc}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate("library")}>
            {ui.openLabel} {ui.nav.library}
          </button>
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <strong style={{ fontSize: 17, color: "var(--danger-text)" }}>{ui.nav.emergency}</strong>
          <p style={{ margin: 0, color: "var(--text-muted)" }}>{ui.emergencyCardDesc}</p>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => onNavigate("emergency")}>
            {ui.viewLabel} {ui.nav.emergency}
          </button>
        </div>
      </div>
    </>
  );
}

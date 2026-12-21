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
          <strong>Important:</strong> {demoCount} document(s) in the Health Library are currently{" "}
          <strong>Demo Samples</strong> for testing. Replace them with verified official MoHFW / NHM / WHO PDFs inside{" "}
          <strong>Health Library</strong> before field use.
        </div>
      )}

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Local Guides Available</span>
          <span className="stat-value">{activeCount}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Clinically Approved Guides</span>
          <span className="stat-value" style={{ color: approvedCount > 0 ? "var(--ok-text)" : "var(--warn-text)" }}>
            {approvedCount}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Saved Guidance</span>
          <span className="stat-value">{savedCount}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Connection Status</span>
          <span className="stat-value" style={{ fontSize: 22 }}>
            {health?.database_ok ? "Offline Ready" : "Starting..."}
          </span>
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 14px", fontSize: 19 }}>Quick Healthcare Topics</h3>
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
          <p style={{ margin: 0, color: "var(--text-muted)" }}>
            Browse formatted healthcare guides with clear headings, lists, tables, and review status.
          </p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate("library")}>
            Open {ui.nav.library}
          </button>
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <strong style={{ fontSize: 17, color: "var(--danger-text)" }}>{ui.nav.emergency}</strong>
          <p style={{ margin: 0, color: "var(--text-muted)" }}>
            Instant warning signs and urgent referral checklist for pregnancy, newborns, bleeding, and breathing issues.
          </p>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => onNavigate("emergency")}>
            View {ui.nav.emergency}
          </button>
        </div>
      </div>
    </>
  );
}

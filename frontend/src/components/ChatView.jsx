import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";
import FormattedContent from "./FormattedContent.jsx";

export default function ChatView({
  ui,
  uiLang,
  defaultSettings,
  pendingPrompt,
  onClearPendingPrompt,
  onOpenCitation,
  onSaveGuidance,
  savedIds,
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState([]);

  function handleVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError("Voice input is not supported in this browser. Try Chrome or Edge, or type your question.");
      return;
    }
    setError("");
    const rec = new SpeechRec();
    rec.lang = uiLang === "hi" ? "hi-IN" : uiLang === "mr" ? "mr-IN" : "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || "";
      if (spoken) setQuery((prev) => (prev ? `${prev} ${spoken}` : spoken));
    };
    rec.onerror = () => {
      setError("Could not hear clearly. Please try speaking again or type your question.");
      setListening(false);
    };
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function submitQuery(textToSend, forcedCategory = null) {
    const trimmed = String(textToSend || "").trim();
    if (!trimmed || loading) return;
    setError("");
    setLoading(true);
    const placeholderId = Date.now();
    setMessages((prev) => [
      ...prev,
      { role: "user", text: trimmed },
      {
        role: "assistant",
        id: placeholderId,
        streaming: true,
        data: {
          query: trimmed,
          detected_language: uiLang,
          safety_status: "ok",
          abstained: false,
          answer: "",
          disclaimer: ui.disclaimerShort,
          citations: [],
          workflow_trace: [],
        },
      },
    ]);
    setQuery("");

    const updatePlaceholder = (updater) =>
      setMessages((prev) => prev.map((m) => (m.id === placeholderId ? updater(m) : m)));

    try {
      await api.chatStream(
        {
          query: trimmed,
          language: "auto",
          category: forcedCategory ?? (category || null),
          top_k: defaultSettings?.top_k || 4,
          use_llm: defaultSettings?.use_local_llm ?? true,
          approved_only: defaultSettings?.approved_only || false,
        },
        {
          onMeta: (meta) =>
            updatePlaceholder((m) => ({
              ...m,
              data: {
                ...m.data,
                detected_language: meta.detected_language,
                citations: meta.citations || [],
                workflow_trace: meta.workflow_trace || [],
              },
            })),
          onToken: (tok) =>
            updatePlaceholder((m) => ({
              ...m,
              data: { ...m.data, answer: (m.data.answer || "") + tok },
            })),
          onDone: (finalData) =>
            updatePlaceholder(() => ({
              role: "assistant",
              id: placeholderId,
              streaming: false,
              data: finalData,
            })),
        }
      );
    } catch (err) {
      setError(err.message || "Could not reach local VEDA AI service. Please make sure the app is running.");
      setMessages((prev) => prev.filter((m) => m.id !== placeholderId));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (pendingPrompt?.text) {
      setCategory(pendingPrompt.category || "");
      submitQuery(pendingPrompt.text, pendingPrompt.category || null);
      onClearPendingPrompt?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt?.text]);

  function handleSubmit(e) {
    e.preventDefault();
    submitQuery(query);
  }

  function statusBadgeClass(status) {
    if (status === "approved") return "badge-green";
    if (status === "rejected") return "badge-red";
    return "badge-amber";
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>{ui.assistantHeading}</h2>
          <p>{ui.assistantSub}</p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setMessages([]);
              setCategory("");
            }}
          >
            {ui.clearChat}
          </button>
        )}
      </div>

      <div className="quick-grid">
        {ui.quickTopics.map((topic) => (
          <button
            key={topic.key}
            type="button"
            className="quick-card"
            onClick={() => submitQuery(topic.q, topic.key)}
          >
            <span className="quick-plus">+</span>
            <span>{topic.label}</span>
          </button>
        ))}
      </div>

      {error && <div className="error-banner">{error}</div>}

      {messages.length === 0 ? (
        <div className="preview-card">
          <div className="preview-eyebrow">{ui.responseLabel}</div>
          <h3 className="preview-title">{ui.defaultCardTitle}</h3>
          <div style={{ color: "var(--text-muted)", fontSize: 16 }}>
            <div>{ui.defaultCardLine1}</div>
            <div>{ui.defaultCardLine2}</div>
          </div>
          <div className="preview-pill">{ui.defaultCardBadge}</div>
        </div>
      ) : (
        <div className="message-list">
          {messages.map((msg, idx) =>
            msg.role === "user" ? (
              <div key={idx} className="msg-user">
                {msg.text}
              </div>
            ) : (
              <div
                key={msg.id || idx}
                className={`msg-assistant ${msg.data.safety_status === "emergency" ? "emergency" : ""}`}
              >
                <div className="msg-header">
                  <div className="preview-eyebrow">
                    {msg.data.safety_status === "emergency"
                      ? "Urgent Safety Alert — Refer Immediately"
                      : ui.responseLabel}
                  </div>
                  <div className="controls-row">
                    {!msg.streaming && msg.data.answer && msg.data.safety_status !== "injection_blocked" && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onSaveGuidance(msg.data)}
                      >
                        {savedIds.has(msg.data.query) ? `✓ ${ui.savedDone}` : ui.save}
                      </button>
                    )}
                  </div>
                </div>

                {msg.data.safety_warning && (
                  <div className="alert-warning">{msg.data.safety_warning}</div>
                )}

                <FormattedContent
                  text={msg.data.answer || (msg.streaming ? "Finding verified local information..." : "")}
                />

                {msg.data.citations?.length > 0 && (
                  <div>
                    <div style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 10, color: "var(--text-muted)" }}>
                      {ui.sourcesHeading} ({msg.data.citations.length})
                    </div>
                    <div className="citations-grid">
                      {msg.data.citations.map((cit, cIdx) => (
                        <div key={cit.chunk_id} className="citation-card">
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                            <strong>
                              [{cIdx + 1}] {cit.title}
                            </strong>
                            <span className={`badge ${statusBadgeClass(cit.review_status)}`}>
                              {ui.statusLabels[cit.review_status] || cit.review_status}
                            </span>
                          </div>
                          <div style={{ fontSize: 13.5, color: "var(--text-subtle)" }}>
                            Page {cit.page_number} · {cit.source_org}
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ alignSelf: "flex-start" }}
                            onClick={() => onOpenCitation(cit.doc_id, cit.page_number)}
                          >
                            {ui.openPage} {cit.page_number} →
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {msg.data.workflow_trace?.length > 0 && (
                  <details style={{ fontSize: 13.5, color: "var(--text-subtle)" }}>
                    <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                      {ui.howFound}
                    </summary>
                    <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {msg.data.citations?.length > 0 && (
                        <span className="badge badge-teal">Matched {msg.data.citations.length} local page(s)</span>
                      )}
                      {msg.data.abstained && (
                        <span className="badge badge-amber">No matching evidence found — safely abstained</span>
                      )}
                      {msg.data.safety_status === "emergency" && (
                        <span className="badge badge-red">Emergency signs detected — call 108</span>
                      )}
                      <span className="badge badge-slate">
                        Time: {msg.data.latency_ms ? `${(msg.data.latency_ms / 1000).toFixed(1)}s` : "—"}
                      </span>
                    </div>
                  </details>
                )}

                <div style={{ fontSize: 13, color: "var(--text-subtle)", borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                  {msg.data.disclaimer || ui.disclaimerShort}
                </div>
              </div>
            )
          )}
        </div>
      )}

      <form className="composer-bar" onSubmit={handleSubmit}>
        <textarea
          rows={1}
          placeholder={ui.askPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submitQuery(query);
            }
          }}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleVoiceInput}
          disabled={loading}
          title="Speak your question"
        >
          {listening ? "Listening..." : "Mic"}
        </button>
        <button type="submit" className="btn btn-primary" disabled={loading || !query.trim()}>
          {loading ? ui.sending : ui.send}
        </button>
      </form>
    </>
  );
}

import React, { useEffect, useRef, useState } from "react";
import {
  Copy,
  Check,
  Volume2,
  Square,
  RotateCcw,
  Bookmark,
  Pencil,
  FileText,
  ArrowDown,
  RefreshCw,
} from "lucide-react";
import { api } from "../services/api.js";
import VedaLogo from "./VedaLogo.jsx";
import FormattedContent from "./FormattedContent.jsx";
import ChatComposer from "./ChatComposer.jsx";
import { useToast } from "./ToastProvider.jsx";

export default function ChatWorkspace({
  ui,
  uiLang,
  messages,
  onMessagesChange,
  activeConvId,
  onEnsureConversation,
  onConversationUpdated,
  availableModels,
  selectedModel,
  onSelectModel,
  defaultSettings,
  onOpenSource,
  onSaveGuidance,
  savedIds,
  onAttachmentUploaded,
}) {
  const { showToast } = useToast();
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);
  const [speakingKey, setSpeakingKey] = useState(null);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState(null);
  const [editingIdx, setEditingIdx] = useState(null);
  const [editDraft, setEditDraft] = useState("");

  const abortRef = useRef(null);
  const scrollRef = useRef(null);

  function scrollToBottom(behavior = "smooth") {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }

  useEffect(() => {
    if (!showScrollDown && messages.length > 0) {
      scrollToBottom(streaming ? "auto" : "smooth");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, streaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distance > 140);
  }

  function handleStop() {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    showToast("Generation stopped.");
  }

  async function sendPrompt(rawText, options = {}) {
    const prompt = String(rawText || "").trim();
    if (!prompt || streaming) return;

    setLastFailedPrompt(null);
    setInput("");
    setStreaming(true);

    const baseMessages = options.replaceFromIdx != null
      ? messages.slice(0, options.replaceFromIdx)
      : messages;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: "user",
      content: prompt,
      citations: [],
    };
    const assistantId = `a-${Date.now() + 1}`;
    const placeholder = {
      id: assistantId,
      role: "assistant",
      content: "",
      citations: [],
      safety_status: "ok",
      disclaimer: ui.disclaimerShort,
      streaming: true,
      query: prompt,
    };

    onMessagesChange([...baseMessages, userMsg, placeholder]);

    let convId = activeConvId;
    try {
      if (!convId) {
        const autoTitle = prompt.length > 44 ? `${prompt.slice(0, 44)}…` : prompt;
        const created = await onEnsureConversation(autoTitle);
        convId = created?.conv_id;
      }
      if (convId && !options.skipPersistUser) {
        await api.appendConversationMessage(convId, {
          role: "user",
          content: prompt,
          detected_language: uiLang,
        });
      }
    } catch {
      // Keep UI responsive even if persistence briefly fails.
    }

    const controller = new AbortController();
    abortRef.current = controller;

    const useLlm = selectedModel !== "extractive" && (defaultSettings?.use_local_llm ?? true);
    const modelArg = selectedModel !== "extractive" ? selectedModel : null;

    let finalAnswer = "";
    let finalPayload = null;

    try {
      await api.chatStream(
        {
          query: prompt,
          language: "auto",
          category: options.category || null,
          top_k: defaultSettings?.top_k || 4,
          use_llm: useLlm,
          approved_only: defaultSettings?.approved_only || false,
          model: modelArg,
        },
        {
          onMeta: (meta) => {
            onMessagesChange((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      citations: meta.citations || [],
                      detected_language: meta.detected_language,
                    }
                  : m
              )
            );
          },
          onToken: (tok) => {
            finalAnswer += tok;
            onMessagesChange((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: (m.content || "") + tok } : m
              )
            );
          },
          onDone: (done) => {
            finalPayload = done;
            finalAnswer = done.answer || finalAnswer;
            onMessagesChange((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: done.answer || m.content,
                      citations: done.citations || m.citations,
                      safety_status: done.safety_status,
                      safety_warning: done.safety_warning,
                      disclaimer: done.disclaimer || ui.disclaimerShort,
                      detected_language: done.detected_language,
                      engine: done.engine,
                      latency_ms: done.latency_ms,
                      abstained: done.abstained,
                      streaming: false,
                      query: prompt,
                    }
                  : m
              )
            );
          },
        },
        controller.signal
      );

      if (convId && finalAnswer) {
        await api.appendConversationMessage(convId, {
          role: "assistant",
          content: finalAnswer,
          citations: finalPayload?.citations || [],
          safety_status: finalPayload?.safety_status || "ok",
          safety_warning: finalPayload?.safety_warning || null,
          disclaimer: finalPayload?.disclaimer || ui.disclaimerShort,
          detected_language: finalPayload?.detected_language || uiLang,
          engine: finalPayload?.engine || "",
          latency_ms: finalPayload?.latency_ms || 0,
          abstained: Boolean(finalPayload?.abstained),
        });
        onConversationUpdated?.();
      }
    } catch (err) {
      if (err.name === "AbortError") {
        onMessagesChange((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, streaming: false } : m))
        );
      } else {
        setLastFailedPrompt(prompt);
        onMessagesChange((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  streaming: false,
                  error: err.message || "Could not reach local VEDA AI service.",
                }
              : m
          )
        );
        showToast(err.message || "Request failed.", "error");
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  }

  function handleCopy(key, text) {
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedKey(key);
        showToast("Response copied.");
        setTimeout(() => setCopiedKey(null), 1600);
      })
      .catch(() => showToast("Copy failed.", "error"));
  }

  function handleSpeak(key, text, lang) {
    if (!window.speechSynthesis) {
      showToast("Read aloud is not supported in this browser.", "error");
      return;
    }
    if (speakingKey === key) {
      window.speechSynthesis.cancel();
      setSpeakingKey(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/\[\d+\]/g, ""));
    utter.lang = lang === "hi" ? "hi-IN" : lang === "mr" ? "mr-IN" : "en-IN";
    utter.onend = () => setSpeakingKey(null);
    utter.onerror = () => setSpeakingKey(null);
    setSpeakingKey(key);
    window.speechSynthesis.speak(utter);
  }

  function findPrecedingUserPrompt(idx) {
    for (let i = idx - 1; i >= 0; i--) {
      if (messages[i].role === "user") return messages[i].content;
    }
    return "";
  }

  const isEmpty = messages.length === 0;

  return (
    <div className="chat-stage">
      {isEmpty ? (
        <div className="welcome-wrap">
          <VedaLogo className="hero-sparkle" size={58} />
          <h2 className="welcome-heading">{ui.assistantHeading}</h2>
          <p className="welcome-sub">Healthcare knowledge. Anywhere. Anytime.</p>

          <div style={{ width: "100%" }}>
            <ChatComposer
              placeholder="Ask VEDA anything about healthcare..."
              uiLang={uiLang}
              value={input}
              onChange={setInput}
              onSend={() => sendPrompt(input)}
              onStop={handleStop}
              streaming={streaming}
              selectedModel={selectedModel}
              onSelectModel={onSelectModel}
              availableModels={availableModels}
              onAttachmentUploaded={onAttachmentUploaded}
            />
          </div>

          <div className="chip-suggestions">
            {ui.quickTopics.map((topic) => (
              <button
                key={topic.key}
                type="button"
                className="suggestion-pill"
                onClick={() => sendPrompt(topic.q, { category: topic.key })}
              >
                {topic.label}
              </button>
            ))}
          </div>

          <div className="composer-disclaimer">
            Reference-based educational guidance • Not a substitute for medical care
          </div>
        </div>
      ) : (
        <>
          <div className="chat-scroll" ref={scrollRef} onScroll={handleScroll}>
            <div className="chat-thread">
              {messages.map((msg, idx) =>
                msg.role === "user" ? (
                  <div key={msg.id || idx} className="user-msg-wrap msg-enter">
                    {editingIdx === idx ? (
                      <div style={{ width: "100%", maxWidth: 640, display: "flex", flexDirection: "column", gap: 8 }}>
                        <textarea
                          rows={2}
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          style={{ width: "100%" }}
                        />
                        <div className="controls-row" style={{ justifyContent: "flex-end" }}>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingIdx(null)}>
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              const next = editDraft.trim();
                              setEditingIdx(null);
                              if (next) sendPrompt(next, { replaceFromIdx: idx });
                            }}
                          >
                            Save & Resend
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="user-bubble">{msg.content}</div>
                        <button
                          type="button"
                          className="user-edit-btn"
                          onClick={() => {
                            setEditingIdx(idx);
                            setEditDraft(msg.content);
                          }}
                        >
                          <Pencil size={12} /> Edit
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div
                    key={msg.id || idx}
                    className={`assistant-row msg-enter ${msg.safety_status === "emergency" ? "assistant-emergency" : ""}`}
                  >
                    <div className="assistant-icon">
                      <VedaLogo size={26} />
                    </div>
                    <div className="assistant-body">
                      <div className="assistant-label">
                        {msg.safety_status === "emergency" ? "VEDA AI · Urgent Referral" : "VEDA AI"}
                      </div>

                      {msg.safety_warning && <div className="alert-warning">{msg.safety_warning}</div>}

                      {msg.error ? (
                        <div className="error-banner" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                          <span>{msg.error}</span>
                          {lastFailedPrompt && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => sendPrompt(lastFailedPrompt, { replaceFromIdx: idx - 1 })}
                            >
                              <RefreshCw size={13} /> Retry
                            </button>
                          )}
                        </div>
                      ) : msg.streaming && !msg.content ? (
                        <div className="skeleton-lines" aria-label="Generating answer">
                          <div className="skeleton-bar" style={{ width: "86%" }} />
                          <div className="skeleton-bar" style={{ width: "70%" }} />
                          <div className="skeleton-bar" style={{ width: "52%" }} />
                        </div>
                      ) : (
                        <FormattedContent text={msg.content} />
                      )}

                      {msg.citations?.length > 0 && (
                        <div className="citations-strip">
                          {msg.citations.map((cit, cIdx) => (
                            <button
                              key={cit.chunk_id || cIdx}
                              type="button"
                              className="citation-chip"
                              onClick={() => onOpenSource({ docId: cit.doc_id, pageNumber: cit.page_number, title: cit.title })}
                              title="Click to preview source page"
                            >
                              <FileText size={14} color="var(--accent)" />
                              <span>
                                [{cIdx + 1}] {cit.title} · p.{cit.page_number}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {!msg.streaming && msg.content && !msg.error && (
                        <div className="msg-actions">
                          <button
                            type="button"
                            className="action-btn"
                            onClick={() => handleCopy(msg.id || idx, msg.content)}
                          >
                            {copiedKey === (msg.id || idx) ? <Check size={14} /> : <Copy size={14} />}
                            <span>{copiedKey === (msg.id || idx) ? "Copied" : "Copy"}</span>
                          </button>

                          <button
                            type="button"
                            className={`action-btn ${speakingKey === (msg.id || idx) ? "active" : ""}`}
                            onClick={() => handleSpeak(msg.id || idx, msg.content, msg.detected_language)}
                          >
                            {speakingKey === (msg.id || idx) ? <Square size={13} /> : <Volume2 size={14} />}
                            <span>{speakingKey === (msg.id || idx) ? "Stop" : "Listen"}</span>
                          </button>

                          <button
                            type="button"
                            className="action-btn"
                            onClick={() => {
                              const prevQ = findPrecedingUserPrompt(idx);
                              if (prevQ) sendPrompt(prevQ, { replaceFromIdx: idx - 1 });
                            }}
                          >
                            <RotateCcw size={14} />
                            <span>Regenerate</span>
                          </button>

                          {msg.safety_status !== "injection_blocked" && (
                            <button
                              type="button"
                              className={`action-btn ${savedIds.has(msg.query || findPrecedingUserPrompt(idx)) ? "active" : ""}`}
                              onClick={() =>
                                onSaveGuidance({
                                  query: msg.query || findPrecedingUserPrompt(idx),
                                  answer: msg.content,
                                  citations: msg.citations || [],
                                })
                              }
                            >
                              <Bookmark size={14} />
                              <span>{savedIds.has(msg.query || findPrecedingUserPrompt(idx)) ? "Saved" : "Save"}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>

            {showScrollDown && (
              <button
                type="button"
                className="scroll-bottom-btn"
                onClick={() => scrollToBottom("smooth")}
                aria-label="Scroll to bottom"
              >
                <ArrowDown size={18} />
              </button>
            )}
          </div>

          <div className="composer-dock">
            <ChatComposer
              placeholder="Ask a follow-up question..."
              uiLang={uiLang}
              value={input}
              onChange={setInput}
              onSend={() => sendPrompt(input)}
              onStop={handleStop}
              streaming={streaming}
              selectedModel={selectedModel}
              onSelectModel={onSelectModel}
              availableModels={availableModels}
              onAttachmentUploaded={onAttachmentUploaded}
            />
            <div className="composer-disclaimer">
              Educational prototype • Medical guidance requires verified sources
            </div>
          </div>
        </>
      )}
    </div>
  );
}

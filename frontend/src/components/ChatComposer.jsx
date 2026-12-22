import React, { useEffect, useRef, useState } from "react";
import { Plus, Mic, MicOff, ArrowUp, Square } from "lucide-react";
import { api } from "../services/api.js";
import { useToast } from "./ToastProvider.jsx";

export default function ChatComposer({
  placeholder,
  uiLang,
  value,
  onChange,
  onSend,
  onStop,
  streaming,
  selectedModel,
  onSelectModel,
  availableModels,
  onAttachmentUploaded,
}) {
  const { showToast } = useToast();
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const [listening, setListening] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Auto-grow multiline textarea smoothly up to 180px.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  function handleVoice() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast("Voice input requires Chrome or Edge.", "error");
      return;
    }
    const rec = new SpeechRec();
    rec.lang = uiLang === "hi" ? "hi-IN" : uiLang === "mr" ? "mr-IN" : "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (evt) => {
      const spoken = evt.results?.[0]?.[0]?.transcript || "";
      if (spoken) onChange(value ? `${value} ${spoken}` : spoken);
    };
    rec.onerror = () => {
      showToast("Could not hear clearly. Please try again.", "error");
      setListening(false);
    };
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function handleAttach(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.uploadDocument(fd);
      showToast(
        res.duplicate
          ? `Already in library: ${res.title}`
          : `Added '${res.title}' (${res.page_count}p) to Health Library.`
      );
      onAttachmentUploaded?.();
    } catch (err) {
      showToast(err.message || "Could not attach document.", "error");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!streaming && value.trim()) onSend();
    }
  }

  return (
    <form
      className="composer-box"
      onSubmit={(e) => {
        e.preventDefault();
        if (streaming) onStop();
        else if (value.trim()) onSend();
      }}
    >
      <textarea
        ref={textareaRef}
        rows={1}
        className="composer-textarea"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        aria-label={placeholder}
      />

      <div className="composer-toolbar">
        <div className="composer-left">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md"
            style={{ display: "none" }}
            onChange={handleAttach}
          />
          <button
            type="button"
            className="icon-btn lg"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            title="Attach local document (.pdf, .txt, .md)"
            aria-label="Attach document"
          >
            <Plus size={19} />
          </button>

          <select
            className="model-pill"
            value={selectedModel}
            onChange={(e) => onSelectModel(e.target.value)}
            aria-label="Choose local AI model"
          >
            {availableModels.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="composer-right">
          <button
            type="button"
            className="icon-btn lg"
            onClick={handleVoice}
            title={listening ? "Listening..." : "Voice input"}
            aria-label="Voice input"
            style={listening ? { color: "var(--accent)", background: "var(--primary-soft)" } : undefined}
          >
            {listening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>

          {streaming ? (
            <button
              type="button"
              className="send-circle stop"
              onClick={onStop}
              title="Stop generating"
              aria-label="Stop generating"
            >
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              className="send-circle"
              disabled={!value.trim()}
              title="Send message (Enter)"
              aria-label="Send message"
            >
              <ArrowUp size={19} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

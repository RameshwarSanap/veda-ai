import React from "react";
import FormattedContent from "./FormattedContent.jsx";

export default function SavedView({ ui, savedItems, onRemove, onOpenCitation }) {
  return (
    <>
      <div className="page-header">
        <div>
          <h2>{ui.savedHeading}</h2>
          <p>{ui.savedSub}</p>
        </div>
      </div>

      {savedItems.length === 0 ? (
        <div className="card empty-state">{ui.noSaved}</div>
      ) : (
        <div className="message-list">
          {savedItems.map((item) => (
            <div key={item.query} className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="msg-header">
                <strong style={{ fontSize: 18, color: "var(--primary)" }}>{item.query}</strong>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onRemove(item.query)}>
                  Remove
                </button>
              </div>
              <FormattedContent text={item.answer} />
              {item.citations?.length > 0 && (
                <div className="controls-row">
                  {item.citations.map((cit, i) => (
                    <button
                      key={cit.chunk_id || i}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onOpenCitation(cit.doc_id, cit.page_number)}
                    >
                      [{i + 1}] {cit.title} · Page {cit.page_number}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

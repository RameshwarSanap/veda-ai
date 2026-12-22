import React from "react";

/**
 * Pure React Markdown/structured-document renderer (no dangerouslySetInnerHTML).
 * Renders headings, paragraphs, bold/italic, inline code, bullet/numbered lists,
 * blockquotes, tables, and inline [1] citation badges.
 */

function renderInline(text, keyPrefix = "") {
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[\d+\])/g;
  let lastIndex = 0;
  let match;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code key={key} className="inline-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (/^\[\d+\]$/.test(token)) {
      parts.push(
        <span key={key} className="cite-pill">
          {token}
        </span>
      );
    } else {
      parts.push(token);
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function isTableSeparator(line) {
  return /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(line.trim());
}

function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function rescueFlattenedMarkdown(raw) {
  let text = String(raw || "").replace(/\r\n/g, "\n");
  // Restore block breaks for any legacy single-line Markdown stored before newline preservation.
  text = text.replace(/([^\n])\s+(#{1,4}\s+)/g, "$1\n\n$2");
  text = text.replace(/([^\n])\s+(>\s+)/g, "$1\n\n$2");
  text = text.replace(/([^\n])\s+(---)\s+/g, "$1\n\n$2\n\n");
  text = text.replace(/([:.!?])\s+([-*]\s+)/g, "$1\n$2");
  text = text.replace(/([:.!?])\s+(\d+\.\s+)/g, "$1\n$2");
  // Remove stray space before punctuation right after inline citations (e.g. "[1] ." -> "[1].").
  text = text.replace(/(\[\d+\])\s+([.,;:!?])/g, "$1$2");
  return text;
}

function parseBlocks(rawText) {
  const lines = rescueFlattenedMarkdown(rawText).split("\n");
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // Heading (# ## ###)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length,
        text: headingMatch[2],
      });
      i++;
      continue;
    }

    // Markdown table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "quote", text: quoteLines.join(" ") });
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""));
        i++;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph (also auto-split very long wall-of-text prose into readable sentence groups)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith(">") &&
      !/^[-*_]{3,}$/.test(lines[i].trim()) &&
      !(lines[i].trim().includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    const paraText = paraLines.join(" ");
    if (paraText.length > 420) {
      const sentences = paraText.match(/[^.।!?]+[.।!?]+|\S+$/g) || [paraText];
      for (let s = 0; s < sentences.length; s += 2) {
        blocks.push({ type: "p", text: sentences.slice(s, s + 2).join(" ").trim() });
      }
    } else {
      blocks.push({ type: "p", text: paraText });
    }
  }
  return blocks;
}

export default function FormattedContent({ text, className = "" }) {
  const blocks = parseBlocks(text);
  if (blocks.length === 0) return null;

  return (
    <div className={`formatted-doc ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === "hr") return <hr key={idx} className="doc-divider" />;
        if (block.type === "heading") {
          const Tag = block.level <= 2 ? "h4" : "h5";
          return (
            <Tag key={idx} className={`doc-h doc-h${block.level}`}>
              {renderInline(block.text, `h-${idx}`)}
            </Tag>
          );
        }
        if (block.type === "quote") {
          return (
            <blockquote key={idx} className="doc-quote">
              {renderInline(block.text, `q-${idx}`)}
            </blockquote>
          );
        }
        if (block.type === "ul") {
          return (
            <ul key={idx} className="doc-list-ul">
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item, `ul-${idx}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={idx} className="doc-list-ol">
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item, `ol-${idx}-${j}`)}</li>
              ))}
            </ol>
          );
        }
        if (block.type === "table") {
          return (
            <div key={idx} className="doc-table-wrap">
              <table className="doc-table">
                <thead>
                  <tr>
                    {block.headers.map((h, hIdx) => (
                      <th key={hIdx}>{renderInline(h, `th-${idx}-${hIdx}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx}>{renderInline(cell, `td-${idx}-${rIdx}-${cIdx}`)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return (
          <p key={idx} className="doc-p">
            {renderInline(block.text, `p-${idx}`)}
          </p>
        );
      })}
    </div>
  );
}

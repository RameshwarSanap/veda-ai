const API_BASE = "/api";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await res.json()
    : await res.text();
  if (!res.ok) {
    const msg =
      typeof data === "object" && data?.detail
        ? data.detail
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export const api = {
  getHealth: () => request("/health"),
  getCategories: () => request("/categories"),
  getDocuments: (category = "") =>
    request(`/documents${category ? `?category=${encodeURIComponent(category)}` : ""}`),
  getDocument: (docId) => request(`/documents/${encodeURIComponent(docId)}`),
  getSettings: () => request("/settings"),
  saveSettings: (payload) =>
    request("/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  search: ({ q, category = "", language = "auto", top_k = 6, approved_only = false }) => {
    const params = new URLSearchParams({ q, language, top_k: String(top_k), approved_only: String(approved_only) });
    if (category) params.set("category", category);
    return request(`/search?${params.toString()}`);
  },
  chat: (payload) =>
    request("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  chatStream: async (payload, handlers = {}, signal = undefined) => {
    const res = await fetch(`${API_BASE}/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
    if (!res.ok || !res.body) {
      throw new Error(`Streaming request failed (${res.status})`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() || "";
      for (const block of blocks) {
        let eventName = "message";
        let dataLine = "";
        for (const line of block.split("\n")) {
          if (line.startsWith("event:")) eventName = line.slice(6).trim();
          if (line.startsWith("data:")) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;
        const parsed = JSON.parse(dataLine);
        if (eventName === "meta") handlers.onMeta?.(parsed);
        if (eventName === "token") handlers.onToken?.(parsed.token || "");
        if (eventName === "done") handlers.onDone?.(parsed);
      }
    }
  },
  uploadDocument: (formData) =>
    request("/documents/upload", {
      method: "POST",
      body: formData,
    }),
  uploadDocumentWithProgress: (formData, onProgress) =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE}/documents/upload`);
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          onProgress?.(Math.round((evt.loaded / evt.total) * 100));
        }
      };
      xhr.onload = () => {
        let parsed = null;
        try {
          parsed = JSON.parse(xhr.responseText || "{}");
        } catch {
          parsed = null;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          reject(new Error(parsed?.detail || `Upload failed (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error("Network error while uploading document."));
      xhr.send(formData);
    }),
  getDocumentVersions: (docId) =>
    request(`/documents/${encodeURIComponent(docId)}/versions`),
  documentFileUrl: (docId) => `${API_BASE}/documents/${encodeURIComponent(docId)}/file`,
  reviewDocument: (docId, payload) =>
    request(`/documents/${encodeURIComponent(docId)}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getDocumentReviews: (docId) =>
    request(`/documents/${encodeURIComponent(docId)}/reviews`),
  getAdminLogs: (limit = 100) =>
    request(`/admin/logs?limit=${encodeURIComponent(String(limit))}`),
  listConversations: (q = "") =>
    request(`/conversations${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  createConversation: (payload) =>
    request("/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  getConversation: (convId) =>
    request(`/conversations/${encodeURIComponent(convId)}`),
  updateConversation: (convId, payload) =>
    request(`/conversations/${encodeURIComponent(convId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  deleteConversation: (convId) =>
    request(`/conversations/${encodeURIComponent(convId)}`, {
      method: "DELETE",
    }),
  appendConversationMessage: (convId, payload) =>
    request(`/conversations/${encodeURIComponent(convId)}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  reindexEmbeddings: () =>
    request("/embeddings/reindex", {
      method: "POST",
    }),
  runEvaluation: (dataset = "starter", topK = 3) =>
    request(`/evaluation/run?dataset=${encodeURIComponent(dataset)}&top_k=${encodeURIComponent(String(topK))}`),
  exportEvaluationUrl: (dataset = "full90", fmt = "md", topK = 3) =>
    `${API_BASE}/evaluation/export?dataset=${encodeURIComponent(dataset)}&fmt=${encodeURIComponent(fmt)}&top_k=${encodeURIComponent(String(topK))}`,
  archiveDocument: (docId) =>
    request(`/documents/${encodeURIComponent(docId)}/archive`, {
      method: "POST",
    }),
  importPackage: (formData) =>
    request("/packages/import", {
      method: "POST",
      body: formData,
    }),
  exportPackageUrl: () => `${API_BASE}/packages/export`,
};

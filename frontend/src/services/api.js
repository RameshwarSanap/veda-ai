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
  uploadDocument: (formData) =>
    request("/documents/upload", {
      method: "POST",
      body: formData,
    }),
  reviewDocument: (docId, payload) =>
    request(`/documents/${encodeURIComponent(docId)}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  reindexEmbeddings: () =>
    request("/embeddings/reindex", {
      method: "POST",
    }),
  runEvaluation: (topK = 3) =>
    request(`/evaluation/run?top_k=${encodeURIComponent(String(topK))}`),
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

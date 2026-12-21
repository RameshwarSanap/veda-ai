/**
 * Shared loader & offline keyword matcher for Windows-exported .vedapkg.json bundles.
 */

export function validateKnowledgePackage(pkg) {
  if (!pkg || typeof pkg !== "object") {
    throw new Error("Knowledge package must be a JSON object.");
  }
  if (!Array.isArray(pkg.documents) || typeof pkg.integrity_sha256 !== "string") {
    throw new Error("Invalid .vedapkg.json: missing 'documents' array or 'integrity_sha256'.");
  }
  if (pkg.integrity_sha256.length !== 64) {
    throw new Error("Invalid .vedapkg.json: integrity_sha256 must be a 64-char hex digest.");
  }
  return {
    packageName: String(pkg.package_name || "veda-ai-local-kb"),
    packageVersion: String(pkg.package_version || "1.0.0"),
    documentCount: pkg.documents.length,
    integritySha256: pkg.integrity_sha256,
  };
}

export function searchPackageLite(pkg, query, limit = 3) {
  const cleaned = String(query || "").normalize("NFC").toLowerCase().trim();
  if (!cleaned) return [];
  const tokens = cleaned.split(/\s+/).filter((t) => t.length > 1);
  if (tokens.length === 0) return [];

  const hits = [];
  for (const doc of pkg.documents || []) {
    for (const chunk of doc.chunks || []) {
      const hay = `${doc.title || ""} ${doc.category || ""} ${chunk.keywords || ""} ${chunk.content || ""}`
        .normalize("NFC")
        .toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 1;
      }
      if (score > 0) {
        hits.push({
          docId: doc.doc_id,
          title: doc.title,
          category: doc.category,
          pageNumber: chunk.page_number,
          reviewStatus: doc.review_status,
          content: chunk.content,
          score,
        });
      }
    }
  }
  hits.sort((a, b) => b.score - a.score || String(a.docId).localeCompare(String(b.docId)));
  return hits.slice(0, Math.max(1, limit));
}

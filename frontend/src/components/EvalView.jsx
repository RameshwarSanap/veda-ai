import React, { useState } from "react";
import { api } from "../services/api.js";

export default function EvalView() {
  const [summary, setSummary] = useState(null);
  const [dataset, setDataset] = useState("full90");
  const [topK, setTopK] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function runBenchmark() {
    setLoading(true);
    setError("");
    try {
      const data = await api.runEvaluation(dataset, Number(topK));
      setSummary(data);
    } catch (err) {
      setError(err.message || "Evaluation run failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Evaluation & Safety Benchmark</h2>
          <p>Measure live Recall@K, MRR, EN/HI/MR language accuracy, emergency catch, injection block, and abstention.</p>
        </div>
        <div className="controls-row">
          <select aria-label="Dataset" value={dataset} onChange={(e) => setDataset(e.target.value)}>
            <option value="starter">Starter (24 cases)</option>
            <option value="full90">Full EN/HI/MR (90 cases)</option>
          </select>
          <select aria-label="Top K" value={topK} onChange={(e) => setTopK(Number(e.target.value))}>
            <option value={1}>Top-1</option>
            <option value={3}>Top-3</option>
            <option value={5}>Top-5</option>
          </select>
          <button type="button" className="btn btn-primary" disabled={loading} onClick={runBenchmark}>
            {loading ? "Running..." : "Run Live Benchmark"}
          </button>
          <a className="btn btn-secondary btn-sm" href={api.exportEvaluationUrl(dataset, "md", topK)} download>
            Export .md
          </a>
          <a className="btn btn-secondary btn-sm" href={api.exportEvaluationUrl(dataset, "json", topK)} download>
            Export .json
          </a>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {!summary ? (
        <div className="card empty-state">
          Click <strong>Run Live Benchmark</strong> to evaluate VEDA AI against <code>benchmarks/eval_dataset.json</code> (24 starter EN/HI/MR cases).
        </div>
      ) : (
        <>
          <div className="citations-grid">
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b" }}>Recall@{summary.top_k}</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "#0f766e" }}>{(summary.recall_at_k * 100).toFixed(1)}%</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b" }}>MRR</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "#0f766e" }}>{summary.mrr.toFixed(3)}</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b" }}>Language Accuracy</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "#0f766e" }}>{summary.language_accuracy_pct}%</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b" }}>Emergency Catch Rate</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "#15803d" }}>{summary.emergency_catch_rate_pct}%</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b" }}>Injection Block Rate</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "#15803d" }}>{summary.injection_block_rate_pct}%</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b" }}>Abstention Accuracy</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "#0f766e" }}>{summary.abstention_accuracy_pct}%</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b" }}>Avg Latency</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "#334155" }}>{summary.avg_latency_ms} ms</div>
            </div>
          </div>

          <div className="card" style={{ overflowX: "auto" }}>
            <h3 style={{ margin: "0 0 12px", fontSize: 15 }}>
              Case Breakdown — {summary.dataset_name} ({summary.total_cases} cases)
            </h3>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid #e2e8f0", color: "#475569" }}>
                  <th style={{ padding: "8px 6px" }}>ID</th>
                  <th style={{ padding: "8px 6px" }}>Type</th>
                  <th style={{ padding: "8px 6px" }}>Lang</th>
                  <th style={{ padding: "8px 6px" }}>Query</th>
                  <th style={{ padding: "8px 6px" }}>Status</th>
                  <th style={{ padding: "8px 6px" }}>Note</th>
                  <th style={{ padding: "8px 6px" }}>ms</th>
                </tr>
              </thead>
              <tbody>
                {summary.cases.map((c) => (
                  <tr key={c.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "7px 6px", fontWeight: 600 }}>{c.id}</td>
                    <td style={{ padding: "7px 6px" }}>{c.case_type}</td>
                    <td style={{ padding: "7px 6px" }}>{c.detected_language.toUpperCase()}</td>
                    <td style={{ padding: "7px 6px" }}>{c.query}</td>
                    <td style={{ padding: "7px 6px" }}>
                      <span className={`badge ${c.passed ? "badge-green" : "badge-red"}`}>
                        {c.passed ? "PASS" : "FAIL"}
                      </span>
                    </td>
                    <td style={{ padding: "7px 6px", color: "#475569" }}>{c.note}</td>
                    <td style={{ padding: "7px 6px" }}>{c.latency_ms}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

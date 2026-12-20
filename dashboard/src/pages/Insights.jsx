// Insights.jsx - AI insights grounded in verified numbers, anomaly alerts, and "Ask zLens".
import { useState } from "react";
import { api } from "../api";
import { Async, Card, Empty, Table, useApi } from "../components/ui";
import { fmt } from "../utils";

const KIND = { trend: ["Trend", "↗"], warning: ["Needs attention", "!"], tip: ["Suggestion", "✦"], alert: ["Anomaly", "⚡"], info: ["Note", "i"] };

function AiText({ text }) {
  // Gemini answers as "SUMMARY: ... ACTIONS: - ... - ...": show it as a paragraph and a list.
  const m = text.match(/SUMMARY:\s*([\s\S]*?)\s*ACTIONS:\s*([\s\S]*)/i);
  if (!m) return <p className="ai-text">{text}</p>;
  const actions = m[2].split(/\n|(?:^|\s)-\s+/).map((s) => s.replace(/^[-*\d.\s]+/, "").trim()).filter(Boolean);
  return (
    <div className="ai-text">
      <p>{m[1]}</p>
      <h4>Suggested actions</h4>
      <ol>{actions.map((a, i) => <li key={i}>{a}</li>)}</ol>
    </div>
  );
}

export default function Insights({ site, query }) {
  const state = useApi(`/api/sites/${site.id}/insights`, query);
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState(null);
  const [asking, setAsking] = useState(false);

  async function ask(e) {
    e.preventDefault();
    setAsking(true);
    setAnswer(null);
    try { setAnswer(await api(`/api/sites/${site.id}/ask`, { method: "POST", query, body: { question: q } })); }
    catch (err) { setAnswer({ source: "error", answer: err.message }); }
    finally { setAsking(false); }
  }

  return (
    <Async state={state}>
      {(d) => (
        <>
          <Card title={`What's happening on ${site.name}`}
                subtitle="Numbers come straight from your data. The AI only explains them."
                hint="Python calculates every number first. If an AI answer contains any number that is not in the verified data, it is rejected and the rule-based findings are shown instead."
                className="ai-card"
                action={<span className={"badge " + (d.source === "gemini" ? "ai" : "rules")}>{d.source === "gemini" ? "✦ Gemini · grounded" : "Rule-based"}</span>}>
            {d.ai_text ? <AiText text={d.ai_text} /> : <p className="muted">{d.note}</p>}
          </Card>

          <div className="insights">
            {d.insights.length ? d.insights.map((it, i) => (
              <div key={i} className={"insight k-" + it.kind}>
                <div className="insight-kind"><span>{KIND[it.kind][1]}</span>{KIND[it.kind][0]}</div>
                <h4>{it.title}</h4>
                <p>{it.text}</p>
              </div>
            )) : <Empty title="No findings for this period" />}
          </div>

          <div className="grid2">
            <Card title="Ask zLens" subtitle="Ask a question in plain English.">
              <form className="ask" onSubmit={ask}>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Why do mobile visitors leave?" minLength={3} required />
                <button className="btn primary" disabled={asking}>{asking ? "Thinking…" : "Ask"}</button>
              </form>
              <div className="ask-examples">
                {["Where does most traffic come from?", "Why do mobile visitors leave?", "Where do users struggle?", "How is the funnel converting?"].map((x) => (
                  <button key={x} className="chip" onClick={() => setQ(x)}>{x}</button>
                ))}
              </div>
              {answer && <div className={"answer " + answer.source}><span className="badge">{answer.source === "gemini" ? "✦ Gemini" : answer.source === "rules" ? "Rule-based" : "Error"}</span><p>{answer.answer}</p></div>}
            </Card>
            <Card title="Unusual days" subtitle="Days with far more or far fewer visits than normal." hint="Anomaly detection: a day is flagged when it is at least 2 standard deviations (z-score) from the 14 days before it AND at least 25% away from normal.">
              <Table rows={d.anomalies} empty="No unusual days in this period" columns={[
                { key: "date", label: "Date", render: (r) => new Date(r.date + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }) },
                { key: "direction", label: "Type", render: (r) => <span className={"pill " + (r.direction === "spike" ? "up" : "down")}>{r.direction === "spike" ? "▲ Spike" : "▼ Drop"}</span> },
                { key: "pageviews", label: "Page views", num: true, render: (r) => fmt(r.pageviews) },
                { key: "expected", label: "Normal", num: true },
                { key: "z_score", label: "z-score", num: true },
              ]} />
            </Card>
          </div>

          <details className="facts">
            <summary>Show the verified numbers sent to the AI</summary>
            <pre>{JSON.stringify(d.facts, null, 2)}</pre>
          </details>
        </>
      )}
    </Async>
  );
}

// Settings.jsx - add a website, get its unique tracking snippet, check installation, edit or delete.
import { useEffect, useState } from "react";
import { api } from "../api";
import { Card } from "../components/ui";
import { timeAgo } from "../utils";

function SiteCard({ site, onChanged }) {
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ name: site.name, domain: site.domain, record_sessions: site.record_sessions });
  const [copied, setCopied] = useState(false);
  const live = site.last_event_at && Date.now() - new Date(site.last_event_at).getTime() < 24 * 3600 * 1000;

  const copy = async () => {
    try { await navigator.clipboard.writeText(site.snippet); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };
  const save = async (e) => { e.preventDefault(); await api(`/api/websites/${site.id}`, { method: "PATCH", body: form }); setEdit(false); onChanged(); };
  const remove = async () => {
    if (!window.confirm(`Delete ${site.name} and ALL its analytics data? This cannot be undone.`)) return;
    await api(`/api/websites/${site.id}`, { method: "DELETE" });
    onChanged();
  };

  return (
    <Card title={site.name} subtitle={site.domain ? `Accepts data from ${site.domain} (and localhost)` : "Accepts data from any domain"}
          action={<span className={"status " + (live ? "ok" : "wait")}>{live ? "● Receiving data" : "○ Waiting for data"}</span>}>
      <div className="snippet-label">Tracking snippet · paste before <code>&lt;/head&gt;</code> on every page</div>
      <div className="snippet"><code>{site.snippet}</code><button className="btn ghost small" onClick={copy}>{copied ? "Copied ✓" : "Copy"}</button></div>
      <div className="site-meta muted small">Tracking ID <code>{site.tracking_id}</code> · last event {timeAgo(site.last_event_at)} · session replay {site.record_sessions ? "on" : "off"}</div>
      <div className="snippet-label">Custom events (optional)</div>
      <div className="snippet"><code>{'zlens.track("enroll_click", { course: "genai" })  or  <button data-zlens-event="enroll_click">'}</code></div>
      {edit ? (
        <form className="inline-form" onSubmit={save}>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <input value={form.domain} placeholder="domain, e.g. zverse.vercel.app" onChange={(e) => setForm({ ...form, domain: e.target.value })} />
          <label className="check"><input type="checkbox" checked={form.record_sessions} onChange={(e) => setForm({ ...form, record_sessions: e.target.checked })} /> Record sessions</label>
          <button className="btn primary small">Save</button><button type="button" className="link" onClick={() => setEdit(false)}>Cancel</button>
        </form>
      ) : (
        <div className="site-actions"><button className="btn ghost small" onClick={() => setEdit(true)}>Edit</button><button className="link danger" onClick={remove}>Delete website</button></div>
      )}
    </Card>
  );
}

export default function Settings({ sites, reloadSites, selectSite }) {
  const [form, setForm] = useState({ name: "", domain: "" });
  const [error, setError] = useState(null);

  // Refresh the list every time this page opens, so "last event" and the status are current.
  useEffect(() => { reloadSites(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function add(e) {
    e.preventDefault();
    setError(null);
    try {
      const s = await api("/api/websites", { method: "POST", body: { ...form, record_sessions: true } });
      setForm({ name: "", domain: "" });
      await reloadSites();
      selectSite(s.id);
    } catch (err) { setError(err.message); }
  }

  return (
    <>
      <Card title="Add a website" subtitle="zLens creates a unique tracking ID and a one-line snippet for it">
        <form className="inline-form" onSubmit={add}>
          <input placeholder="Website name, e.g. zVerse" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <input placeholder="Domain (optional), e.g. zverse.vercel.app" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} />
          <button className="btn primary">Add website</button>
        </form>
        {error && <div className="form-error">{error}</div>}
        <p className="muted small">Setting a domain blocks other websites from sending data with this tracking ID. Localhost is always allowed for testing.</p>
      </Card>
      <div className="grid2">{sites.map((s) => <SiteCard key={s.id} site={s} onChanged={reloadSites} />)}</div>
    </>
  );
}

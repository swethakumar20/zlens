// Events.jsx - custom events, form completion, most-clicked elements, and funnels (with a builder).
import { useState } from "react";
import { api } from "../api";
import { Async, BarList, Card, Empty, Table, useApi } from "../components/ui";
import { fmt, pct, SERIES, niceName } from "../utils";

function FunnelView({ f, onDelete }) {
  const first = f.steps[0] ? f.steps[0].sessions : 0;
  return (
    <Card title={f.name} subtitle={`${pct(f.steps.length ? f.steps[f.steps.length - 1].conversion : 0)} of visits that started the funnel completed it`}
          action={<button className="link danger" onClick={onDelete}>Delete</button>}>
      <div className="funnel">
        {f.steps.map((s, i) => (
          <div key={i} className="fstep">
            <div className="fstep-label"><b>{i + 1}. {s.label}</b><small className="muted">{s.type === "page" ? "page " : "event "}{s.value}</small></div>
            <div className="fbar-track" title={`${fmt(s.sessions)} visits`}>
              <div className="fbar" style={{ width: `${first ? Math.max(1.5, (s.sessions / first) * 100) : 0}%`, background: SERIES[0] }} />
            </div>
            <div className="fnum"><b>{fmt(s.sessions)}</b><small>{pct(s.conversion)}</small></div>
            {i > 0 && <div className="fdrop">▼ {pct(s.drop_off)} dropped before this step</div>}
          </div>
        ))}
      </div>
    </Card>
  );
}

function FunnelBuilder({ siteId, onSaved }) {
  const [name, setName] = useState("");
  const [steps, setSteps] = useState([{ type: "page", value: "/", label: "Home" }, { type: "event", value: "", label: "" }]);
  const [error, setError] = useState(null);
  const update = (i, k, v) => setSteps(steps.map((s, j) => (j === i ? { ...s, [k]: v } : s)));

  async function save(e) {
    e.preventDefault();
    setError(null);
    try {
      await api(`/api/sites/${siteId}/funnels`, { method: "POST", body: { name, steps: steps.map((s) => ({ ...s, label: s.label || s.value })) } });
      setName("");
      onSaved();
    } catch (err) { setError(err.message); }
  }
  return (
    <Card title="Create a funnel" subtitle="Each step is a page (like /courses) or an action name.">
      <form className="builder" onSubmit={save}>
        <input placeholder="Funnel name, e.g. Enrollment" value={name} onChange={(e) => setName(e.target.value)} required />
        {steps.map((s, i) => (
          <div className="brow" key={i}>
            <span className="bnum">{i + 1}</span>
            <select value={s.type} onChange={(e) => update(i, "type", e.target.value)}><option value="page">Page</option><option value="event">Event</option></select>
            <input placeholder={s.type === "page" ? "/courses" : "event or form name"} value={s.value} onChange={(e) => update(i, "value", e.target.value)} required />
            <input placeholder="Label (optional)" value={s.label} onChange={(e) => update(i, "label", e.target.value)} />
            {steps.length > 2 && <button type="button" className="link danger" onClick={() => setSteps(steps.filter((_, j) => j !== i))}>Remove</button>}
          </div>
        ))}
        <div className="brow-actions">
          {steps.length < 8 && <button type="button" className="btn ghost" onClick={() => setSteps([...steps, { type: "page", value: "", label: "" }])}>+ Add step</button>}
          <button className="btn primary">Save funnel</button>
        </div>
        {error && <div className="form-error">{error}</div>}
      </form>
    </Card>
  );
}

export default function Events({ site, query }) {
  const ev = useApi(`/api/sites/${site.id}/events`, query);
  const fu = useApi(`/api/sites/${site.id}/funnels`, query);

  const remove = async (id) => { await api(`/api/sites/${site.id}/funnels/${id}`, { method: "DELETE" }); fu.reload(); };

  return (
    <>
      <h2 className="section">What people click and send</h2>
      <Async state={ev}>
        {(d) => (
          <div className="grid3">
            <Card title="Key actions" hint="Important actions the website reports, like an enroll button or a certificate being issued (custom events).">
              <Table rows={d.custom} empty="No custom events" columns={[
                { key: "name", label: "Event", render: (r) => <><b>{niceName(r.name)}</b><div className="path">{r.name}</div></> },
                { key: "count", label: "Count", num: true, render: (r) => fmt(r.count) },
                { key: "sessions", label: "Visits", num: true, render: (r) => fmt(r.sessions) },
              ]} />
            </Card>
            <Card title="Forms" hint="Started = typed in at least one field. Only field names are recorded, never what people type.">
              <Table rows={d.forms} empty="No form activity" columns={[
                { key: "name", label: "Form", render: (r) => <b>{niceName(r.name)}</b> },
                { key: "started", label: "Started", num: true },
                { key: "submitted", label: "Sent", num: true },
                { key: "abandoned", label: "Left", num: true },
                { key: "completion_rate", label: "Done", num: true, render: (r) => pct(r.completion_rate) },
              ]} />
            </Card>
            <Card title="Most clicked buttons & links" hint="Real clicks only, named by the text people see on the button.">
              <BarList items={d.top_clicks.map((c) => ({ label: c.element, clicks: c.clicks }))} valueKey="clicks" />
            </Card>
          </div>
        )}
      </Async>
      <h2 className="section">Funnels <span className="muted small">where people drop out of a journey</span></h2>
      <Async state={fu} isEmpty={(d) => !d.length} empty={<Empty title="No funnels yet">Create one below.</Empty>}>
        {(list) => <div className="grid2">{list.map((f) => <FunnelView key={f.id} f={f} onDelete={() => remove(f.id)} />)}</div>}
      </Async>
      <FunnelBuilder siteId={site.id} onSaved={fu.reload} />

    </>
  );
}

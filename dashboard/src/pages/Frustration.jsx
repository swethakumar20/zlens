// Frustration.jsx - where users struggle: rage clicks, dead clicks, abandoned forms, errors.
import { Async, Card, Table, useApi, Empty } from "../components/ui";
import { fmt, pageName } from "../utils";

export default function Frustration({ site, query, go }) {
  const state = useApi(`/api/sites/${site.id}/frustration`, query);
  const watch = (id) => { localStorage.setItem("zlens_replay", id); go("recordings"); };

  return (
    <Async state={state} isEmpty={(d) => !d.pages.length}
           empty={<Empty title="No frustration signals in this period">Nobody rage-clicked, clicked dead areas or abandoned a form. Good news.</Empty>}>
      {(d) => (
        <>
          <Card title="Pages ranked by frustration score"
                subtitle="Score = (3 × rage clicks + dead clicks + 2 × abandoned forms + 2 × errors) per 100 page views">
            <Table rows={d.pages} columns={[
              { key: "path", label: "Page", render: (r) => <><b>{pageName(r.path)}</b> <span className="path">{r.path}</span></> },
              { key: "score", label: "Score", num: true, render: (r) => <span className={"score " + (r.score >= 50 ? "high" : r.score >= 15 ? "mid" : "low")}>{r.score}</span> },
              { key: "views", label: "Views", num: true, render: (r) => fmt(r.views) },
              { key: "rage_clicks", label: "Rage clicks", num: true },
              { key: "dead_clicks", label: "Dead clicks", num: true },
              { key: "form_abandons", label: "Forms left", num: true },
              { key: "errors", label: "JS errors", num: true },
            ]} />
          </Card>
          <div className="grid2">
            <Card title="Visits with the most signals" subtitle="Watch what happened">
              <Table rows={d.sessions} columns={[
                { key: "session_id", label: "Visit", render: (r) => <code>{r.session_id.slice(0, 10)}…</code> },
                { key: "signals", label: "Signals", num: true },
                { key: "watch", label: "", render: (r) => (r.has_recording ? <button className="btn ghost small" onClick={() => watch(r.session_id)}>▶ Watch replay</button> : <span className="muted small">no replay</span>) },
              ]} />
            </Card>
            <Card title="What the signals mean">
              <ul className="explain">
                <li><b>Rage click</b>: 3+ clicks within 1 second in the same spot. The visitor expected something to happen.</li>
                <li><b>Dead click</b>: a click on something that is not clickable and does not look clickable, often an image or heading people think is a link.</li>
                <li><b>Abandoned form</b>: the visitor typed into a form and left the page without submitting.</li>
                <li><b>JS error</b>: a script error on the page, which can break buttons silently.</li>
              </ul>
            </Card>
          </div>
        </>
      )}
    </Async>
  );
}

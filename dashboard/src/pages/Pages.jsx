// Pages.jsx - every page with views, visitors, time on page, scroll, bounce and exit rate.
import { Async, Card, Table, useApi } from "../components/ui";
import { duration, fmt, pct, pageName } from "../utils";

export default function Pages({ site, query }) {
  const state = useApi(`/api/sites/${site.id}/pages`, query);
  return (
    <Card title="All pages" subtitle="Bounce rate counts visits that STARTED on the page and viewed nothing else">
      <Async state={state} isEmpty={(d) => !d.length}>
        {(rows) => (
          <Table rows={rows} columns={[
            { key: "path", label: "Page", render: (r) => <div><b>{pageName(r.path)}</b> <span className="path">{r.path}</span><div className="muted small">{r.title}</div></div> },
            { key: "views", label: "Views", num: true, render: (r) => fmt(r.views) },
            { key: "visitors", label: "Visitors", num: true, render: (r) => fmt(r.visitors) },
            { key: "avg_time", label: "Avg. time", num: true, render: (r) => duration(r.avg_time) },
            { key: "avg_scroll", label: "Avg. scroll", num: true, render: (r) => (r.avg_scroll === null ? "–" : r.avg_scroll + "%") },
            { key: "entries", label: "Entrances", num: true, render: (r) => fmt(r.entries) },
            { key: "bounce_rate", label: "Bounce", num: true, render: (r) => pct(r.bounce_rate) },
            { key: "exit_rate", label: "Exit rate", num: true, render: (r) => pct(r.exit_rate) },
          ]} />
        )}
      </Async>
    </Card>
  );
}

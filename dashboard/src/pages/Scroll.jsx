// Scroll.jsx - how far down each page visitors scroll (25 / 50 / 75 / 100% of the page).
import { Async, Card, Table, useApi } from "../components/ui";
import { Bars } from "../components/charts";
import { fmt, pct, pageName } from "../utils";

export default function Scroll({ site, query }) {
  const state = useApi(`/api/sites/${site.id}/scroll`, query);
  return (
    <Async state={state} isEmpty={(d) => !d.views}>
      {(d) => (
        <>
          <div className="grid2">
            <Card title="Scroll reach, all pages" subtitle={`Share of ${fmt(d.views)} page views that reached each depth · average depth ${d.avg_depth}%`}>
              <Bars data={["25", "50", "75", "100"].map((m) => ({ mark: m + "%", reach: d.overall[m] }))} xKey="mark" yKey="reach" name="Page views reaching" suffix="%" />
            </Card>
            <Card title="How to read this">
              <p>If only a small share of visitors reach <b>75%</b> of a page, anything placed in its lower part (buttons, prices, forms) is seen by few people.</p>
              <p className="muted">Measured as the deepest point each page view reached, sent when the visitor leaves the page.</p>
            </Card>
          </div>
          <Card title="By page">
            <Table rows={d.pages} columns={[
              { key: "path", label: "Page", render: (r) => <><b>{pageName(r.path)}</b> <span className="path">{r.path}</span></> },
              { key: "views", label: "Views", num: true, render: (r) => fmt(r.views) },
              { key: "avg_depth", label: "Avg. depth", num: true, render: (r) => r.avg_depth + "%" },
              ...["25", "50", "75", "100"].map((m) => ({
                key: m, label: `Reached ${m}%`, num: true,
                render: (r) => <span className="reach"><i style={{ width: r.reach[m] + "%" }} />{pct(r.reach[m])}</span>,
              })),
            ]} />
          </Card>
        </>
      )}
    </Async>
  );
}

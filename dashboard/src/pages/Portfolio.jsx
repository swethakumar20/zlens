// Portfolio.jsx - every zPROx product side by side: the "one tool across all websites" view.
import { Async, Card, CountUp, Empty, useApi } from "../components/ui";
import { MiniLine } from "../components/charts";
import { duration, fmt, pct, SERIES, pageName, niceName } from "../utils";

function Change({ v, goodWhenUp = true }) {
  if (v === null || v === undefined) return <span className="muted">–</span>;
  const good = (v >= 0) === goodWhenUp;
  return <span className={"delta " + (good ? "good" : "bad")}>{v >= 0 ? "▲" : "▼"} {Math.abs(v).toFixed(1)}%</span>;
}

export default function Portfolio({ query, go, selectSite }) {
  const state = useApi("/api/portfolio", query);
  return (
    <Async state={state} isEmpty={(d) => !d.length} empty={<Empty title="No websites yet">Add one under Websites &amp; snippet.</Empty>}>
      {(sites) => {
        const total = sites.reduce((a, s) => ({ pv: a.pv + s.kpis.pageviews, v: a.v + s.kpis.visitors, s: a.s + s.kpis.sessions }), { pv: 0, v: 0, s: 0 });
        return (
          <>
            <div className="kpis three">
              <div className="kpi"><div className="kpi-label">Page views, all websites</div><div className="kpi-value"><CountUp value={fmt(total.pv)} /></div></div>
              <div className="kpi"><div className="kpi-label">Visitors, all websites</div><div className="kpi-value"><CountUp value={fmt(total.v)} /></div><div className="kpi-foot muted">counted per website</div></div>
              <div className="kpi"><div className="kpi-label">Visits, all websites</div><div className="kpi-value"><CountUp value={fmt(total.s)} /></div></div>
            </div>
            <div className="portfolio">
              {sites.map((s, i) => (
                <Card key={s.id} className="product" title={s.name} subtitle={s.domain || ""}
                      action={<button className="btn ghost" onClick={() => { selectSite(s.id); go("overview"); }}>Open →</button>}>
                  <div className="product-kpis">
                    <div><small>Visitors</small><b>{fmt(s.kpis.visitors)}</b><Change v={s.changes.visitors} /></div>
                    <div><small>Sessions</small><b>{fmt(s.kpis.sessions)}</b><Change v={s.changes.sessions} /></div>
                    <div><small>Bounce rate</small><b>{pct(s.kpis.bounce_rate)}</b><Change v={s.changes.bounce_rate} goodWhenUp={false} /></div>
                    <div><small>Time on page</small><b>{duration(s.kpis.avg_time_on_page)}</b><Change v={s.changes.avg_time_on_page} /></div>
                  </div>
                  <div className="spark-label muted">Page views per day</div>
                  <MiniLine data={s.spark} color={SERIES[i % SERIES.length]} height={56} />
                  <div className="product-foot">
                    <span>Top source: <b>{s.top_source ? niceName(s.top_source) : "–"}</b></span>
                    <span>Most friction: <b>{s.worst_page ? pageName(s.worst_page) : "none"}</b></span>
                  </div>
                </Card>
              ))}
            </div>
          </>
        );
      }}
    </Async>
  );
}

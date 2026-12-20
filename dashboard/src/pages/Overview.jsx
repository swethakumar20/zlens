// Overview.jsx - the main report: the PDF's core metrics, change vs previous period, traffic trend.
import { useState } from "react";
import { Async, BarList, Card, Kpi, useApi, Empty } from "../components/ui";
import { TrendChart, Donut } from "../components/charts";
import { duration, fmt, pct, pageName } from "../utils";

const METRICS = [["pageviews", "Page views"], ["visitors", "Visitors"], ["sessions", "Sessions"]];

const RANGE_WORDS = { today: "Today", "7d": "In the last 7 days", "30d": "In the last 30 days", "90d": "In the last 90 days" };
const SOURCE_WORDS = { direct: "people typing the address or using a bookmark", search: "search engines", social: "social media",
  referral: "links on other websites", campaign: "marketing campaigns" };

// One plain-English paragraph that answers "how did we do?" before any chart.
function Headline({ d, site, range, go }) {
  const k = d.kpis, ch = d.changes;
  const when = RANGE_WORDS[range.key] || `From ${range.from} to ${range.to}`;
  const trend = ch.sessions === null || ch.sessions === undefined ? "" : Math.abs(ch.sessions) < 1 ? ", about the same as before"
    : ch.sessions > 0 ? `, up ${ch.sessions.toFixed(0)}% on the period before` : `, down ${Math.abs(ch.sessions).toFixed(0)}% on the period before`;
  const src = d.top_sources[0], page = d.top_pages[0];
  const mood = ch.sessions > 5 ? "up" : ch.sessions < -5 ? "down" : "flat";
  return (
    <div className={"headline " + mood}>
      <div className="headline-ic">{mood === "up" ? "↗" : mood === "down" ? "↘" : "→"}</div>
      <div>
        <p className="headline-big">{when}, <b>{site.name}</b> had <b>{fmt(k.sessions)} visits</b> from <b>{fmt(k.visitors)} people</b>{trend}.</p>
        <p className="headline-small">
          {src && <>Most visitors came from <b>{SOURCE_WORDS[src.source] || src.source}</b>. </>}
          {page && <>The most viewed page was <b>{page.path === "/" ? "the home page" : pageName(page.path)}</b>. </>}
          {k.bounce_rate !== null && <>{Math.round(k.bounce_rate)}% left after one page.</>}
        </p>
      </div>
      <button className="btn ghost small" onClick={() => go("insights")}>✦ Ask AI why</button>
    </div>
  );
}

export default function Overview({ site, query, go, range }) {
  const state = useApi(`/api/sites/${site.id}/overview`, query);
  const [metric, setMetric] = useState("pageviews");

  return (
    <Async state={state}>
      {(d) => (
        <>
          {d.kpis.sessions === 0 && (
            <div className="banner">No visits in this period yet. Open <b>Websites &amp; snippet</b> to check the snippet is installed, or pick a longer date range.</div>
          )}
          {d.simulated_share > 0 && (
            <div className="banner info">
              {d.simulated_share}% of these visits are <b>demo history</b> added for the trend charts. Clicks, heatmaps and replays show real visits only.
            </div>
          )}
          {d.kpis.sessions > 0 && <Headline d={d} site={site} range={range} go={go} />}
          <div className="kpis">
            <Kpi label="Visitors" value={fmt(d.kpis.visitors)} change={d.changes.visitors} hint="Different people (browsers) who visited. One person visiting twice counts once." />
            <Kpi label="Visits (sessions)" value={fmt(d.kpis.sessions)} change={d.changes.sessions} hint="Each time someone comes to the website. A visit ends after 30 minutes of no activity." />
            <Kpi label="Page views" value={fmt(d.kpis.pageviews)} change={d.changes.pageviews} hint="How many pages were opened in total." />
            <Kpi label="Time on a page" value={duration(d.kpis.avg_time_on_page)} change={d.changes.avg_time_on_page} hint="Average time people actively spend on one page." />
            <Kpi label="Bounce rate" value={pct(d.kpis.bounce_rate)} change={d.changes.bounce_rate} goodWhenUp={false} hint="Visits where the person left after seeing only one page. Lower is better." />
            <Kpi label="Pages per visit" value={d.kpis.pages_per_session} change={d.changes.pages_per_session} hint="How many pages one visit looks at, on average." />
          </div>

          <Card title="Traffic over time" subtitle={d.granularity === "hour" ? "Each hour" : "Each day"}
                action={<div className="seg small">{METRICS.map(([k, l]) => <button key={k} className={metric === k ? "on" : ""} onClick={() => setMetric(k)}>{l}</button>)}</div>}>
            <TrendChart data={d.series} dataKey={metric} name={METRICS.find((m) => m[0] === metric)[1]} />
          </Card>

          <div className="grid2">
            <Card title="Top pages" action={<button className="link" onClick={() => go("pages")}>All pages →</button>}>
              <BarList items={d.top_pages.map((p) => ({ label: <>{pageName(p.path)} <small className="path">{p.path}</small></>, views: p.views }))} valueKey="views" />
            </Card>
            <Card title="Where visitors come from" action={<button className="link" onClick={() => go("acquisition")}>Details →</button>}>
              {d.top_sources.length ? (
                <Donut items={d.top_sources.map((s) => ({ key: s.source, label: s.source[0].toUpperCase() + s.source.slice(1), sessions: s.sessions,
                  share: Math.round((s.sessions / d.kpis.sessions) * 1000) / 10 }))} />
              ) : <Empty />}
            </Card>
          </div>
        </>
      )}
    </Async>
  );
}

// Realtime.jsx - who is on the site right now. Refreshes every 5 seconds.
import { pageName, niceName } from "../utils";
import { useEffect } from "react";
import { Async, BarList, Card, Empty, useApi } from "../components/ui";
import { Bars } from "../components/charts";

const LABELS = { pageview: "Viewed", click: "Clicked", rage_click: "Rage click", dead_click: "Dead click", scroll: "Scrolled",
  page_leave: "Left page", form_start: "Started form", form_submit: "Submitted form", form_abandon: "Abandoned form",
  custom: "Event", error: "JS error", performance: "Page loaded" };

export default function Realtime({ site }) {
  const state = useApi(`/api/sites/${site.id}/realtime`, {});
  useEffect(() => { const t = setInterval(state.reload, 5000); return () => clearInterval(t); }, [state.reload]);

  return (
    <Async state={state}>
      {(d) => (
        <>
          <div className="grid2">
            <Card title="Right now" subtitle="Visitors active in the last 5 minutes · updates every 5 seconds">
              <div className="live-number"><span className="pulse" />{d.active_visitors}<small>active visitors</small></div>
              <BarList items={d.active_pages.map((p) => ({ label: <>{pageName(p.path)} <small className="path">{p.path}</small></>, visitors: p.visitors }))} valueKey="visitors" />
            </Card>
            <Card title="Page views per minute" subtitle="Last 30 minutes">
              <Bars data={d.pageviews_per_minute.map((v, i) => ({ m: i - 29 === 0 ? "now" : `${i - 29}m`, v }))} xKey="m" yKey="v" name="Page views" />
            </Card>
          </div>
          <Card title="Live event stream" subtitle="Every interaction as it arrives (mouse movement hidden)">
            {d.recent_events.length ? (
              <div className="stream">
                {d.recent_events.map((e, i) => (
                  <div key={i} className={"stream-row t-" + e.type}>
                    <span className="time">{new Date(e.ts).toLocaleTimeString()}</span>
                    <span className="etype">{LABELS[e.type] || e.type}</span>
                    <span className="epath">{pageName(e.path)}</span>
                    <span className="muted">{["custom", "form_submit", "form_start", "form_abandon"].includes(e.type) ? niceName(e.detail) : e.detail}</span>
                  </div>
                ))}
              </div>
            ) : <Empty title="Nothing in the last 30 minutes">Open one of your websites in another tab and click around: events appear here within seconds.</Empty>}
          </Card>
        </>
      )}
    </Async>
  );
}

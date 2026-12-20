// Audience.jsx - device, browser, operating system and country.
import { Async, BarList, Card, Table, useApi } from "../components/ui";
import { Donut } from "../components/charts";
import { flag, fmt, pct } from "../utils";

export default function Audience({ site, query }) {
  const state = useApi(`/api/sites/${site.id}/audience`, query);
  return (
    <Async state={state} isEmpty={(d) => !d.devices.length}>
      {(d) => (
        <>
          <div className="grid3">
            <Card title="Devices"><Donut items={d.devices} height={190} /></Card>
            <Card title="Browsers"><BarList items={d.browsers} /></Card>
            <Card title="Operating systems"><BarList items={d.os} /></Card>
          </div>
          <div className="grid2">
            <Card title="Countries" subtitle="From the hosting platform's country header, or the browser's time zone. IP addresses are never stored.">
              <Table rows={d.countries} columns={[
                { key: "label", label: "Country", render: (r) => <span>{flag(r.key)} {r.label}</span> },
                { key: "sessions", label: "Sessions", num: true, render: (r) => fmt(r.sessions) },
                { key: "share", label: "Share", num: true, render: (r) => pct(r.share) },
                { key: "bounce_rate", label: "Bounce", num: true, render: (r) => pct(r.bounce_rate) },
              ]} />
            </Card>
            <Card title="Device quality" subtitle="Compare how engaged each device type is">
              <Table rows={d.devices} columns={[
                { key: "label", label: "Device" },
                { key: "sessions", label: "Sessions", num: true, render: (r) => fmt(r.sessions) },
                { key: "visitors", label: "Visitors", num: true, render: (r) => fmt(r.visitors) },
                { key: "bounce_rate", label: "Bounce", num: true, render: (r) => pct(r.bounce_rate) },
              ]} />
            </Card>
          </div>
        </>
      )}
    </Async>
  );
}

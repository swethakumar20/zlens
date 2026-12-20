// Acquisition.jsx - traffic sources: direct, search, social, referral and UTM campaigns.
import { Async, Card, Table, useApi } from "../components/ui";
import { Donut } from "../components/charts";
import { fmt, pct } from "../utils";

export default function Acquisition({ site, query }) {
  const state = useApi(`/api/sites/${site.id}/sources`, query);
  return (
    <Async state={state} isEmpty={(d) => !d.channels.length}>
      {(d) => (
        <>
          <div className="grid2">
            <Card title="Channels" subtitle="How each visit arrived">
              <Donut items={d.channels} />
            </Card>
            <Card title="Channel quality" subtitle="Bounce rate shows which channels bring engaged visitors">
              <Table rows={d.channels} columns={[
                { key: "label", label: "Channel" },
                { key: "sessions", label: "Sessions", num: true, render: (r) => fmt(r.sessions) },
                { key: "visitors", label: "Visitors", num: true, render: (r) => fmt(r.visitors) },
                { key: "bounce_rate", label: "Bounce", num: true, render: (r) => pct(r.bounce_rate) },
              ]} />
              <p className="muted small">Direct = no referrer · Search = Google, Bing… · Social = Instagram, LinkedIn, YouTube, WhatsApp… · Referral = other websites · Campaign = links with UTM tags</p>
            </Card>
          </div>
          <div className="grid2">
            <Card title="Referring websites">
              <Table rows={d.referrers} empty="No referring websites in this period" columns={[
                { key: "label", label: "Website" },
                { key: "sessions", label: "Sessions", num: true, render: (r) => fmt(r.sessions) },
                { key: "bounce_rate", label: "Bounce", num: true, render: (r) => pct(r.bounce_rate) },
              ]} />
            </Card>
            <Card title="Campaigns (UTM)" subtitle="Add ?utm_source=…&utm_campaign=… to links you share">
              <Table rows={d.campaigns} empty="No campaign links used in this period" columns={[
                { key: "utm_campaign", label: "Campaign", render: (r) => r.utm_campaign || "(none)" },
                { key: "utm_source", label: "Source / medium", render: (r) => `${r.utm_source || "–"} / ${r.utm_medium || "–"}` },
                { key: "sessions", label: "Sessions", num: true, render: (r) => fmt(r.sessions) },
                { key: "pages_per_session", label: "Pages/visit", num: true },
              ]} />
            </Card>
          </div>
        </>
      )}
    </Async>
  );
}

// App.jsx - the dashboard shell: login gate, sidebar, site selector, date filter and page switching.
import { useEffect, useMemo, useState } from "react";
import { api, clearSession, getToken, getUser } from "./api";
import { presetRange, tzOffset } from "./utils";
import { Loading, ErrorBox } from "./components/ui";
import Login from "./pages/Login";
import Portfolio from "./pages/Portfolio";
import Overview from "./pages/Overview";
import Realtime from "./pages/Realtime";
import Acquisition from "./pages/Acquisition";
import Audience from "./pages/Audience";
import Pages from "./pages/Pages";
import Heatmaps from "./pages/Heatmaps";
import Scroll from "./pages/Scroll";
import Events from "./pages/Events";
import Recordings from "./pages/Recordings";
import Frustration from "./pages/Frustration";
import Insights from "./pages/Insights";
import Settings from "./pages/Settings";

// Plain-language navigation. Core reports first; the bonus features live together under "Advanced".
const NAV = [
  { group: "Start here", items: [
    ["overview", "◧", "Summary", "The key numbers for one website, in plain words."],
    ["realtime", "◉", "Live now", "Who is on the website right now and what they are doing."],
    ["portfolio", "◫", "All websites", "Every website side by side."]] },
  { group: "Reports", items: [
    ["acquisition", "⇢", "Traffic sources", "Where visitors come from: direct, search, social or other sites."],
    ["audience", "◎", "Visitors", "Devices, browsers and countries."],
    ["pages", "▦", "Pages", "Which pages people view, how long they stay and where they leave."]] },
  { group: "Advanced", advanced: true, items: [
    ["insights", "✦", "AI insights", "Plain-English findings and alerts, checked against the real numbers."],
    ["heatmaps", "✺", "Click heatmaps", "Where people click on each page."],
    ["scroll", "↧", "Scroll depth", "How far down each page people read."],
    ["events", "⚑", "Clicks & funnels", "Buttons people press and where they drop out of a journey."],
    ["recordings", "▶", "Session replays", "Watch real visits, with typed text hidden."],
    ["frustration", "⚠", "Frustration", "Pages where people rage-click, hit errors or give up on forms."]] },
  { group: "Setup", items: [["settings", "⚙", "Websites & snippet", "Add a website and copy its tracking code."]] },
];
const PAGES = { portfolio: Portfolio, overview: Overview, realtime: Realtime, acquisition: Acquisition, audience: Audience,
  pages: Pages, heatmaps: Heatmaps, scroll: Scroll, events: Events, recordings: Recordings, frustration: Frustration,
  insights: Insights, settings: Settings };
const INFO = Object.fromEntries(NAV.flatMap((g) => g.items.map(([k, , t, d]) => [k, { title: t, desc: d, advanced: !!g.advanced }])));

export default function App() {
  const [user, setUser] = useState(getToken() ? getUser() : null);
  if (!user) return <Login onLogin={setUser} />;
  return <Dashboard user={user} />;
}

function Dashboard({ user }) {
  const [page, setPage] = useState(localStorage.getItem("zlens_page") || "overview");
  const [sites, setSites] = useState(null);
  const [siteId, setSiteId] = useState(Number(localStorage.getItem("zlens_site")) || null);
  const [range, setRange] = useState(presetRange("7d"));
  const [error, setError] = useState(null);
  const [menu, setMenu] = useState(false);

  const loadSites = () =>
    api("/api/websites")
      .then((list) => {
        setSites(list);
        if (!list.find((s) => s.id === siteId)) setSiteId(list[0] ? list[0].id : null);
      })
      .catch((e) => setError(e.message));
  useEffect(() => { loadSites(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { localStorage.setItem("zlens_page", page); }, [page]);
  useEffect(() => { if (siteId) localStorage.setItem("zlens_site", siteId); }, [siteId]);

  const site = sites && sites.find((s) => s.id === siteId);
  const query = useMemo(() => ({ from: range.from, to: range.to, tz: tzOffset() }), [range]);

  if (error) return <div className="center"><ErrorBox error={error} onRetry={() => { setError(null); loadSites(); }} /></div>;
  if (!sites) return <div className="center"><Loading text="Loading your websites…" /></div>;

  const needsSite = !["portfolio", "settings"].includes(page);
  const Page = PAGES[page] || Overview;
  const info = INFO[page] || INFO.overview;
  const noSites = sites.length === 0;

  return (
    <div className="shell">
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
      <aside className={"sidebar" + (menu ? " open" : "")}>
        <div className="brand">
          <div className="brand-mark">z</div>
          <div><div className="brand-name">z<span>Lens</span></div><div className="brand-sub">Website analytics</div></div>
        </div>
        <nav>
          {NAV.map((g) => (
            <div key={g.group} className={g.advanced ? "nav-advanced" : ""}>
              <div className="nav-group">{g.group}{g.advanced && <span className="adv-tag">Bonus</span>}</div>
              {g.items.map(([key, icon, label]) => (
                <button key={key} className={"nav-item" + (page === key ? " active" : "")} onClick={() => { setPage(key); setMenu(false); }}>
                  <span className="nav-ico">{icon}</span>{label}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-user">
          <div className="avatar">{(user.name || "U")[0].toUpperCase()}</div>
          <div className="who"><b>{user.name}</b><small>{user.email}</small></div>
          <button className="link" onClick={() => { clearSession(); window.location.reload(); }}>Sign out</button>
        </div>
        <div className="powered">Powered by <img src="/zprox-logo.png" alt="zPROx" /></div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-btn" aria-label="Open menu" onClick={() => setMenu(true)}>☰</button>
            <div>
              <h1>{info.title}{info.advanced && <span className="adv-pill">Advanced</span>}</h1>
              <p className="page-desc">{info.desc}</p>
            </div>
          </div>
          <div className="filters">
            {needsSite && !noSites && (
              <label className="select-wrap" title="Switch website">
                <span>Website</span>
                <select value={siteId || ""} onChange={(e) => setSiteId(Number(e.target.value))}>
                  {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
            )}
            {page !== "settings" && page !== "realtime" && <DateFilter range={range} setRange={setRange} />}
          </div>
        </header>

        <div className="content" key={page + (site ? site.id : "")}>
          {needsSite && noSites ? (
            <div className="card onboarding">
              <h2>Add your first website</h2>
              <p className="muted">zLens needs a website to track. Add one and paste its snippet into the site's HTML.</p>
              <button className="btn primary" onClick={() => setPage("settings")}>Add a website</button>
            </div>
          ) : (
            <Page key={(site && site.id) + page} site={site} sites={sites} range={range} query={query}
                  go={setPage} reloadSites={loadSites} selectSite={setSiteId} />
          )}
        </div>
      </main>
    </div>
  );
}

function DateFilter({ range, setRange }) {
  const presets = [["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["90d", "90 days"]];
  const [custom, setCustom] = useState(range.key === "custom");
  return (
    <div className="datefilter">
      <div className="seg">
        {presets.map(([k, l]) => (
          <button key={k} className={range.key === k ? "on" : ""} onClick={() => setRange(presetRange(k))}>{l}</button>
        ))}
      </div>
      {custom ? (
        <span className="custom-dates">
          <input type="date" aria-label="From date" value={range.from} max={range.to} onChange={(e) => setRange({ key: "custom", from: e.target.value, to: range.to })} />
          <span className="muted">to</span>
          <input type="date" aria-label="To date" value={range.to} min={range.from} onChange={(e) => setRange({ key: "custom", from: range.from, to: e.target.value })} />
        </span>
      ) : <button className="btn ghost small" onClick={() => setCustom(true)}>Custom dates</button>}
    </div>
  );
}

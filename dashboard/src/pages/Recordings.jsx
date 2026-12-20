// Recordings.jsx - session replay. rrweb rebuilds the page from the recorded snapshot and
// plays back every mouse move, click, scroll and change. Typed text was masked when recorded.
import { useEffect, useRef, useState } from "react";
import { Replayer } from "rrweb";
import "rrweb/dist/rrweb.min.css";
import { api } from "../api";
import { Async, Card, Empty, Loading, ErrorBox, useApi } from "../components/ui";
import { duration, pageName } from "../utils";

function Player({ siteId, sessionId }) {
  const box = useRef(null);
  const replayer = useRef(null);
  const [state, setState] = useState({ loading: true, error: null, meta: null });
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState({ cur: 0, total: 0 });
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    let timer;
    let cancelled = false;   // React may start this twice in development: only the latest start may play
    setState({ loading: true, error: null, meta: null });
    api(`/api/sites/${siteId}/recordings/${sessionId}`)
      .then((rec) => {
        if (cancelled) return;
        if (!rec.events || rec.events.length < 2) throw new Error("This recording has too little data to play.");
        box.current.innerHTML = "";
        const r = new Replayer(rec.events, { root: box.current, skipInactive: true, showWarning: false, mouseTail: { strokeStyle: "#e11d2e" } });
        replayer.current = r;
        const metaEvt = rec.events.find((e) => e.type === 4);
        const w = (metaEvt && metaEvt.data.width) || 1280, h = (metaEvt && metaEvt.data.height) || 800;
        const fit = () => {
          const s = Math.min(1, box.current.parentElement.clientWidth / w);
          r.wrapper.style.transform = `scale(${s})`;
          r.wrapper.style.transformOrigin = "top left";
          box.current.style.height = h * s + "px";
        };
        fit();
        setState({ loading: false, error: null, meta: rec.meta });
        r.play();
        setPlaying(true);
        timer = setInterval(() => {
          const total = r.getMetaData().totalTime;
          const cur = Math.min(total, r.getCurrentTime());
          setProgress({ cur, total });
          if (cur >= total) setPlaying(false);
        }, 250);
      })
      .catch((e) => { if (!cancelled) setState({ loading: false, error: e.message, meta: null }); });
    return () => { cancelled = true; clearInterval(timer); if (replayer.current) replayer.current.pause(); };
  }, [siteId, sessionId]);

  const toggle = () => {
    const r = replayer.current;
    if (!r) return;
    if (playing) { r.pause(); setPlaying(false); }
    else { r.play(progress.cur >= progress.total ? 0 : progress.cur); setPlaying(true); }
  };
  const seek = (e) => {
    const r = replayer.current;
    if (!r) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - rect.left) / rect.width) * progress.total;
    r.play(t); setPlaying(true);
  };
  const changeSpeed = (s) => { setSpeed(s); if (replayer.current) replayer.current.setConfig({ speed: s }); };

  return (
    <div>
      {state.loading && <Loading text="Loading recording…" />}
      {state.error && <ErrorBox error={state.error} />}
      <div className="player-frame"><div ref={box} className="player" /></div>
      {!state.error && (
        <div className="player-controls">
          <button className="btn primary" onClick={toggle}>{playing ? "Pause" : "Play"}</button>
          <div className="progress" onClick={seek}><i style={{ width: progress.total ? (progress.cur / progress.total) * 100 + "%" : 0 }} /></div>
          <span className="muted">{duration(progress.cur / 1000)} / {duration(progress.total / 1000)}</span>
          <div className="seg small">{[1, 2, 4].map((s) => <button key={s} className={speed === s ? "on" : ""} onClick={() => changeSpeed(s)}>{s}×</button>)}</div>
        </div>
      )}
      {state.meta && (
        <div className="player-meta muted">
          {state.meta.device} · {state.meta.browser} on {state.meta.os} · {state.meta.country} · source: {state.meta.source}
          <div className="journey">{state.meta.pages.map((p, i) => <span key={i}>{pageName(p.path)}</span>)}</div>
        </div>
      )}
    </div>
  );
}

export default function Recordings({ site, query }) {
  const list = useApi(`/api/sites/${site.id}/recordings`, query);
  const [selected, setSelected] = useState(localStorage.getItem("zlens_replay"));
  useEffect(() => { localStorage.removeItem("zlens_replay"); }, []);

  return (
    <div className="rec-layout">
      <Card title="Recorded visits" subtitle="Newest first · inputs are masked" className="rec-list">
        <Async state={list} isEmpty={(d) => !d.length}
               empty={<Empty title="No recordings in this period">Visits to your sites are recorded automatically. Open a demo site, click around, then come back.</Empty>}>
          {(rows) => rows.map((r) => (
            <button key={r.session_id} className={"rec-item" + (selected === r.session_id ? " on" : "")} onClick={() => setSelected(r.session_id)}>
              <div><b>{new Date(r.started_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</b>
                <span className="muted"> · {duration(r.duration_s)} · {r.pageviews} {r.pageviews === 1 ? "page" : "pages"}</span></div>
              <div className="muted small">{r.device} · {r.browser} · {r.country} · starts on {pageName(r.entry_path)}</div>
              {(r.rage_clicks > 0 || r.dead_clicks > 0) && (
                <div className="flags">{r.rage_clicks > 0 && <span className="flag-bad">⚠ {r.rage_clicks} rage</span>}{r.dead_clicks > 0 && <span className="flag-warn">{r.dead_clicks} dead clicks</span>}</div>
              )}
            </button>
          ))}
        </Async>
      </Card>
      <Card title="Replay" className="rec-player">
        {selected ? <Player key={selected} siteId={site.id} sessionId={selected} /> : <Empty title="Pick a recording on the left" />}
      </Card>
    </div>
  );
}

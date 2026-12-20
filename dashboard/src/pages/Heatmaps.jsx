// Heatmaps.jsx - clicks (or mouse movement) drawn on top of the real page.
// The page loads in an iframe with ?zlens_preview=1 so viewing it here is not tracked.
// Click positions are stored as x = % of page width, y = px from the top, so they line up on any screen.
import { useEffect, useRef, useState } from "react";
import { Async, BarList, Card, Empty, useApi } from "../components/ui";
import { fmt, pageName } from "../utils";

const FRAME_W = 1280;

function drawHeat(canvas, points, width, height, radius) {
  const ctx = canvas.getContext("2d");
  canvas.width = width;
  canvas.height = height;
  ctx.clearRect(0, 0, width, height);
  if (!points.length) return;
  // 1) Draw every point as a soft transparent circle: overlapping circles get darker (= more clicks).
  const shadow = document.createElement("canvas");
  shadow.width = width; shadow.height = height;
  const s = shadow.getContext("2d");
  const alpha = Math.min(0.35, Math.max(0.04, 6 / Math.sqrt(points.length)));
  points.forEach((p) => {
    const x = (p.x / 100) * width, y = p.y;
    const g = s.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, `rgba(0,0,0,${alpha})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    s.fillStyle = g;
    s.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  });
  // 2) Colour by density: one hue (red), light to dark, more opaque where there are more clicks.
  const img = s.getImageData(0, 0, width, height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    if (a < 0.02) continue;
    const t = Math.min(1, a * 1.6);
    d[i] = 255 - Math.round(40 * t);
    d[i + 1] = Math.round(190 - 170 * t);
    d[i + 2] = Math.round(120 - 90 * t);
    d[i + 3] = Math.round(70 + 170 * t);
  }
  ctx.putImageData(img, 0, 0);
}

export default function Heatmaps({ site, query }) {
  const [path, setPath] = useState(null);
  const [mode, setMode] = useState("clicks");
  const state = useApi(`/api/sites/${site.id}/heatmap`, { ...query, path });
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const [scale, setScale] = useState(0.7);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / FRAME_W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [state.data]);

  const d = state.data;
  const height = d ? Math.min(6000, Math.max(800, d.page_height)) : 800;
  useEffect(() => {
    if (!d || !canvasRef.current) return;
    drawHeat(canvasRef.current, mode === "clicks" ? d.clicks : d.moves, FRAME_W, height, mode === "clicks" ? 28 : 22);
  }, [d, mode, height]);

  const src = d && d.page_url ? d.page_url + (d.page_url.includes("?") ? "&" : "?") + "zlens_preview=1" : null;

  return (
    <Async state={state}>
      {(d) => (
        <div className="heat-layout">
          <Card title="Pages" subtitle="By number of clicks" className="heat-side">
            {d.pages.length ? (
              <div className="page-picker">
                {d.pages.map((p) => (
                  <button key={p.path} className={p.path === d.path ? "on" : ""} onClick={() => setPath(p.path)}>
                    <span>{pageName(p.path)} <small className="path">{p.path}</small></span><b>{fmt(p.clicks)}</b>
                  </button>
                ))}
              </div>
            ) : <Empty title="No clicks yet">Heatmaps use real clicks only. Open a demo site and click around.</Empty>}
            <h4 className="mini-title">Most clicked on {pageName(d.path)}</h4>
            <BarList items={d.top_elements.map((e) => ({ label: e.element, clicks: e.clicks }))} valueKey="clicks" />
          </Card>
          <Card title={`Heatmap · ${pageName(d.path)}`}
                subtitle={`${fmt(d.total_clicks)} clicks · ${d.rage_clicks} rage clicks · ${d.dead_clicks} dead clicks`}
                action={<div className="seg small">
                  <button className={mode === "clicks" ? "on" : ""} onClick={() => setMode("clicks")}>Clicks</button>
                  <button className={mode === "moves" ? "on" : ""} onClick={() => setMode("moves")}>Mouse movement</button>
                </div>}>
            <div className="heat-wrap" ref={wrapRef} style={{ height: height * scale }}>
              <div className="heat-stage" style={{ width: FRAME_W, height, transform: `scale(${scale})` }}>
                {src ? <iframe title="page preview" src={src} width={FRAME_W} height={height} scrolling="no" />
                     : <div className="heat-noframe">Page preview unavailable (no real visit to this page yet)</div>}
                <canvas ref={canvasRef} className="heat-canvas" />
              </div>
            </div>
            <div className="heat-scale"><span>fewer</span><i /><span>more {mode === "clicks" ? "clicks" : "movement"}</span></div>
          </Card>
        </div>
      )}
    </Async>
  );
}

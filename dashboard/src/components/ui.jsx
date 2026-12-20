// ui.jsx - reusable building blocks: data loading hook, cards, KPI tiles, tables, bar lists.
import { useEffect, useRef, useState, useCallback } from "react";
import { api } from "../api";
import { colorFor, fmt } from "../utils";

// Loads data from the backend and re-loads when `deps` change (site, dates...).
export function useApi(path, query, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const load = useCallback(() => {
    if (!path) return;
    setState((s) => ({ ...s, loading: true, error: null }));
    api(path, { query })
      .then((data) => setState({ data, loading: false, error: null }))
      .catch((e) => setState({ data: null, loading: false, error: e.message }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, JSON.stringify(query)]);
  useEffect(load, [load, ...deps]);
  return { ...state, reload: load };
}

export function Card({ title, subtitle, action, children, className = "", hint }) {
  return (
    <section className={"card " + className}>
      {(title || action) && (
        <div className="card-head">
          <div>
            {title && <h3>{title}<Hint text={hint} /></h3>}
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

// Small "?" that explains a term in plain words on hover or keyboard focus.
export function Hint({ text }) {
  if (!text) return null;
  return <span className="hint" tabIndex={0} aria-label={text} data-tip={text}>?</span>;
}

const reduceMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Animates the first number inside a formatted value ("1,234", "45.2%", "2m 05s" keeps its text).
export function CountUp({ value }) {
  const text = String(value ?? "–");
  const m = text.match(/^(\d[\d,]*)(\.\d+)?(.*)$/);
  const [shown, setShown] = useState(m && !reduceMotion() ? text.replace(/\d/g, "0") : text);
  const raf = useRef();
  useEffect(() => {
    if (!m || reduceMotion()) { setShown(text); return; }
    const target = Number((m[1] + (m[2] || "")).replace(/,/g, ""));
    const decimals = m[2] ? m[2].length - 1 : 0;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 900), v = target * (1 - Math.pow(1 - p, 3));
      setShown(v.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + m[3]);
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{shown}</>;
}

// KPI tile with change vs previous period. `goodWhenUp=false` for metrics like bounce rate.
export function Kpi({ label, value, change, goodWhenUp = true, hint, sub }) {
  let delta = null;
  if (change !== null && change !== undefined) {
    const up = change >= 0;
    const good = up === goodWhenUp;
    delta = (
      <span className={"delta " + (change === 0 ? "flat" : good ? "good" : "bad")}>
        {up ? "▲" : "▼"} {Math.abs(change).toFixed(1)}%
      </span>
    );
  }
  return (
    <div className="kpi">
      <div className="kpi-label">{label}<Hint text={hint} /></div>
      <div className="kpi-value"><CountUp value={value} /></div>
      <div className="kpi-foot">{delta ? <>{delta}<span className="muted"> {sub || "vs before"}</span></> : <span className="muted">no earlier data to compare</span>}</div>
    </div>
  );
}

export const Loading = ({ text = "Loading…" }) => <div className="state"><div className="spin" />{text}</div>;
export const Empty = ({ title = "No data yet", children }) => (
  <div className="state empty"><b>{title}</b>{children && <div className="muted">{children}</div>}</div>
);
export const ErrorBox = ({ error, onRetry }) => (
  <div className="state error"><b>Something went wrong</b><div>{error}</div>{onRetry && <button className="btn ghost" onClick={onRetry}>Try again</button>}</div>
);

// Wraps a block with loading / error / empty states.
export function Async({ state, isEmpty, empty, children }) {
  if (state.loading && !state.data) return <Loading />;
  if (state.error) return <ErrorBox error={state.error} onRetry={state.reload} />;
  if (!state.data || (isEmpty && isEmpty(state.data))) return empty || <Empty />;
  return children(state.data);
}

export function Table({ columns, rows, empty = "No data for this period" }) {
  if (!rows || !rows.length) return <Empty title={empty} />;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{columns.map((c) => <th key={c.key} className={c.num ? "num" : ""}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{columns.map((c) => <td key={c.key} className={c.num ? "num" : ""}>{c.render ? c.render(r) : r[c.key]}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Horizontal bars, label on the left and value on the right (good for top-N lists).
export function BarList({ items, valueKey = "sessions", labelKey = "label", colorKey, suffix, max }) {
  if (!items || !items.length) return <Empty title="No data for this period" />;
  const top = max || Math.max(...items.map((i) => i[valueKey] || 0), 1);
  return (
    <div className="barlist">
      {items.map((it, i) => (
        <div className="barrow" key={i} title={typeof it[labelKey] === "string" ? `${it[labelKey]}: ${fmt(it[valueKey])}${suffix || ""}` : undefined}>
          <div className="barfill" style={{ animationDelay: `${i * 50}ms`, width: `${Math.max(2, (it[valueKey] / top) * 100)}%`, background: colorKey ? colorFor(it[colorKey], i) + "26" : "#257de01f" }} />
          <span className="barlabel">{it[labelKey]}</span>
          <span className="barvalue">{fmt(it[valueKey])}{suffix}{it.share !== undefined && <small> · {it.share}%</small>}</span>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items }) {
  return (
    <div className="legend">
      {items.map((it, i) => (
        <span key={i}><i style={{ background: it.color }} />{it.label}</span>
      ))}
    </div>
  );
}

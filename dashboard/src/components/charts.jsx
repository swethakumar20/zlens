// charts.jsx - chart components on top of Recharts, styled once so every chart looks the same:
// thin 2px lines, hairline grid, one y-axis, hover tooltip on every chart.
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { INK, SERIES, colorFor, fmt } from "../utils";

const axis = { stroke: INK.axis, tick: { fill: INK.secondary, fontSize: 12 }, tickLine: false };

function Tip({ active, payload, label, suffix = "" }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="chart-tip">
      {label && <div className="tip-title">{label}</div>}
      {payload.map((p, i) => (
        <div key={i} className="tip-row">
          <i style={{ background: p.color || p.payload.fill }} />
          <span>{p.name}</span><b>{fmt(p.value)}{suffix}</b>
        </div>
      ))}
    </div>
  );
}

const shortDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : v);

// One measure over time (the metric switcher picks which), with a soft area under the line.
export function TrendChart({ data, dataKey, name, height = 280 }) {
  // The line "draws" left to right with a CSS wipe (keyed so it replays when the metric changes).
  return (
    <div className="draw-in" key={dataKey}><ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={SERIES[0]} stopOpacity={0.22} />
            <stop offset="100%" stopColor={SERIES[0]} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={INK.grid} vertical={false} />
        <XAxis dataKey="bucket" {...axis} tickFormatter={shortDate} minTickGap={24} />
        <YAxis {...axis} axisLine={false} allowDecimals={false} width={48} />
        <Tooltip content={<Tip />} labelFormatter={shortDate} cursor={{ stroke: INK.axis }} />
        <Area type="monotone" dataKey={dataKey} name={name} stroke={SERIES[0]} strokeWidth={2} fill="url(#trendFill)" isAnimationActive={false}
              dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff" }} />
      </AreaChart>
    </ResponsiveContainer></div>
  );
}

export function MiniLine({ data, color = SERIES[0], height = 40 }) {
  const rows = data.map((v, i) => ({ i, v }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={rows} margin={{ top: 4, right: 2, left: 2, bottom: 4 }}>
        <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

// Share of a whole (devices, channels): donut with a legend that also carries the numbers.
export function Donut({ items, valueKey = "sessions", labelKey = "label", height = 220 }) {
  const total = items.reduce((a, b) => a + (b[valueKey] || 0), 0);
  return (
    <div className="donut">
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={items} dataKey={valueKey} nameKey={labelKey} innerRadius="62%" outerRadius="92%" paddingAngle={1.5}
               stroke="#fff" strokeWidth={2} animationDuration={800}>
            {items.map((it, i) => <Cell key={i} fill={colorFor(it.key, i)} />)}
          </Pie>
          <Tooltip content={<Tip />} />
          <text x="50%" y="47%" textAnchor="middle" fill={INK.primary} fontSize="22" fontWeight="800" fontFamily="Montserrat, Inter, sans-serif">{fmt(total)}</text>
          <text x="50%" y="58%" textAnchor="middle" fill={INK.secondary} fontSize="12">visits</text>
        </PieChart>
      </ResponsiveContainer>
      <div className="donut-legend">
        {items.map((it, i) => (
          <div key={i}><i style={{ background: colorFor(it.key, i) }} /><span>{it[labelKey]}</span><b>{it.share}%</b></div>
        ))}
      </div>
    </div>
  );
}

// Vertical bars for a small set of ordered categories (e.g. pageviews per minute, scroll marks).
export function Bars({ data, xKey, yKey, name, color = SERIES[0], height = 200, suffix = "" }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }} barCategoryGap="18%">
        <CartesianGrid stroke={INK.grid} vertical={false} />
        <XAxis dataKey={xKey} {...axis} />
        <YAxis {...axis} axisLine={false} allowDecimals={false} width={44} />
        <Tooltip content={<Tip suffix={suffix} />} cursor={{ fill: "#00000008" }} />
        <Bar dataKey={yKey} name={name} fill={color} radius={[4, 4, 0, 0]} animationDuration={800} />
      </BarChart>
    </ResponsiveContainer>
  );
}

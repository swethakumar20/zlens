// utils.js - small helpers: number formats, date ranges, chart colours.

// Chart colours: the validated categorical order (colour-blind safe adjacent pairs).
// Assigned in this fixed order, never cycled or picked by rank.
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
export const INK = { primary: "#191919", secondary: "#666666", grid: "#e7e7e7", axis: "#c2c2c2" };

// Stable colour per category, so "Mobile" is always the same colour on every chart.
const FIXED = {
  direct: 0, search: 1, social: 2, referral: 3, campaign: 4,
  desktop: 0, mobile: 1, tablet: 2,
};
export function colorFor(key, index) {
  const k = String(key || "").toLowerCase();
  return SERIES[(k in FIXED ? FIXED[k] : index) % SERIES.length];
}

export const fmt = (n) => (n === null || n === undefined ? "–" : Number(n).toLocaleString("en-IN"));
export const pct = (n) => (n === null || n === undefined ? "–" : `${Number(n).toFixed(1)}%`);
export function duration(sec) {
  if (sec === null || sec === undefined) return "–";
  sec = Math.round(sec);
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60), s = sec % 60;
  return m < 60 ? `${m}m ${String(s).padStart(2, "0")}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

function iso(d) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}
export function presetRange(key) {
  const to = new Date();
  const from = new Date();
  const days = { today: 0, "7d": 6, "30d": 29, "90d": 89 }[key] ?? 6;
  from.setDate(to.getDate() - days);
  return { key, from: iso(from), to: iso(to) };
}
export const tzOffset = () => -new Date().getTimezoneOffset();   // India = 330

export function flag(code) {
  if (!code || code.length !== 2) return "🌐";
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));
}

export function timeAgo(isoString) {
  if (!isoString) return "never";
  const sec = Math.max(0, (Date.now() - new Date(isoString).getTime()) / 1000);
  const say = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (sec < 60) return say(Math.round(sec), "second");
  if (sec < 3600) return say(Math.round(sec / 60), "minute");
  if (sec < 86400) return say(Math.round(sec / 3600), "hour");
  return say(Math.round(sec / 86400), "day");
}

// Friendly page name for people who don't read URLs: "/" -> "Home", "/courses" -> "Courses".
export function pageName(path) {
  if (!path || path === "/") return "Home";
  const last = path.split("?")[0].replace(/\/+$/, "").split("/").pop() || "Home";
  return last.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

// "enroll_click" / "chat-form" -> "Enroll click" / "Chat form"
export const niceName = (s) => String(s || "").replace(/[-_]+/g, " ").trim().replace(/\bai\b/gi, "AI").replace(/\bcsv\b/gi, "CSV").replace(/^\w/, (c) => c.toUpperCase());

"""
insights.py - AI insights that never invent numbers.

1. CALCULATE  build_facts(): Python/pandas compute verified metrics for this period and the previous one.
2. DETECT     detect_anomalies(): a day is unusual when it is 2+ standard deviations away from the
              average of the 14 days before it (z-score). rule_insights() turns facts into findings.
3. EXPLAIN    gemini_summary(): Gemini gets ONLY the facts JSON and is told to use only those numbers.
4. CHECK      numbers_are_grounded(): every number in the AI's answer must exist in the facts.
              If not (or if there is no API key / the service is down), the rule-based text is shown.
"""
import hashlib
import json
import re
import time
from datetime import timedelta

import httpx
import pandas as pd
from sqlalchemy.orm import Session

from ..analytics import behaviour, metrics
from ..analytics.data import events_df
from ..config import GEMINI_API_KEY, GEMINI_MODEL
from ..models import Funnel, Website
from ..utils.dates import DateRange

MIN_SESSIONS = 20      # below this, trends are not reliable and we say so
_cache: dict[str, tuple[float, dict]] = {}


# ---------------- 1. Facts ----------------
def build_facts(db: Session, site: Website, rng: DateRange) -> dict:
    ov = metrics.overview(db, site, rng)
    aud = metrics.audience(db, site, rng)
    src = metrics.sources(db, site, rng)
    pg = metrics.pages(db, site, rng)[:5]
    fr = behaviour.frustration(db, site, rng)["pages"][:3]
    funnels = []
    for f in db.query(Funnel).filter(Funnel.website_id == site.id).limit(3):
        res = behaviour.funnel(db, site, rng, f.steps)
        funnels.append({"name": f.name, "steps": [{"step": s["label"], "sessions": s["sessions"],
                                                    "conversion_pct": s["conversion"]} for s in res]})
    return {
        "website": site.name,
        "period_days": rng.days,
        "current": ov["kpis"],
        "previous_period": ov["previous"],
        "change_pct": ov["changes"],
        "channels": [{"channel": c["label"], "sessions": c["sessions"], "share_pct": c["share"],
                      "bounce_rate": c["bounce_rate"]} for c in src["channels"]],
        "devices": [{"device": d["label"], "sessions": d["sessions"], "share_pct": d["share"],
                     "bounce_rate": d["bounce_rate"]} for d in aud["devices"]],
        "top_countries": [{"country": c["label"], "share_pct": c["share"]} for c in aud["countries"][:3]],
        "top_pages": [{"path": p["path"], "views": p["views"], "bounce_rate": p["bounce_rate"],
                       "avg_time_s": p["avg_time"], "exit_rate": p["exit_rate"]} for p in pg],
        "frustration": [{"path": f["path"], "score": f["score"], "rage_clicks": f["rage_clicks"],
                         "dead_clicks": f["dead_clicks"], "form_abandons": f["form_abandons"]} for f in fr],
        "funnels": funnels,
        "anomalies": detect_anomalies(db, site, rng),
        "enough_data": ov["kpis"]["sessions"] >= MIN_SESSIONS,
    }


# ---------------- 2. Detect ----------------
def zscore_anomalies(daily: pd.Series, first_day: str, window: int = 14, threshold: float = 2.0,
                     min_volume: int = 5, min_change: float = 0.25) -> list[dict]:
    """
    Pure function. daily = page views per day (index = "YYYY-MM-DD", sorted, no gaps).
    For each day from first_day on, compare it with the mean and standard deviation of the
    previous `window` days. A day is unusual when BOTH:
      - |z| >= threshold (statistically far from normal), and
      - it differs from the mean by at least min_change (25%), so tiny wobbles on very
        steady traffic are not reported as "anomalies".
    """
    out = []
    values = daily.astype(float)
    for i, (day, x) in enumerate(values.items()):
        if day < first_day or i < 7:
            continue
        base = values.iloc[max(0, i - window):i]
        mean, std = base.mean(), base.std(ddof=0)
        if std == 0 or max(mean, x) < min_volume:
            continue
        z = (x - mean) / std
        if abs(z) >= threshold and abs(x - mean) >= min_change * mean:
            out.append({"date": day, "pageviews": int(x), "expected": round(float(mean), 1),
                        "z_score": round(float(z), 1), "direction": "spike" if z > 0 else "drop"})
    return out


def detect_anomalies(db: Session, site: Website, rng: DateRange) -> list[dict]:
    if rng.days == 1:
        return []
    wide = DateRange(rng.start - timedelta(days=14), rng.end, rng.tz_minutes, rng.days + 14)
    pv = events_df(db, site.id, wide, ["pageview"], ["ts"])
    days = pd.date_range(pd.Timestamp(wide.start) + pd.Timedelta(minutes=rng.tz_minutes),
                         periods=wide.days, freq="D").strftime("%Y-%m-%d")
    if len(pv):
        local = (pd.to_datetime(pv["ts"]) + pd.Timedelta(minutes=rng.tz_minutes)).dt.strftime("%Y-%m-%d")
        daily = local.value_counts().reindex(days, fill_value=0).sort_index()
    else:
        daily = pd.Series(0, index=days)
    first_day = (pd.Timestamp(rng.start) + pd.Timedelta(minutes=rng.tz_minutes)).strftime("%Y-%m-%d")
    # Today is not finished yet, so it would always look like a "drop": leave it out.
    today = (pd.Timestamp.now(tz="UTC").tz_localize(None) + pd.Timedelta(minutes=rng.tz_minutes)).strftime("%Y-%m-%d")
    return zscore_anomalies(daily[daily.index < today], first_day)


def _nice_date(iso: str) -> str:
    """'2026-12-13' -> '13 Dec'."""
    try:
        from datetime import date
        d = date.fromisoformat(str(iso)[:10])
        return f"{d.day} {d.strftime('%b')}"
    except ValueError:
        return str(iso)


def rule_insights(f: dict) -> list[dict]:
    """Plain-English findings from the facts, using explicit rules. Works with no AI at all."""
    out = []
    cur, ch = f["current"], f["change_pct"]
    if not f["enough_data"]:
        out.append({"kind": "info", "title": "Not enough data yet",
                    "text": f"Only {cur['sessions']} visits in this period. Trends become reliable from about "
                            f"{MIN_SESSIONS} visits, so treat these numbers as early signals."})
    if ch.get("visitors") is not None:
        up = ch["visitors"] >= 0
        out.append({"kind": "trend", "title": f"Visitors {'up' if up else 'down'} {abs(ch['visitors'])}%",
                    "text": f"{cur['visitors']} unique visitors this period vs {f['previous_period']['visitors']} "
                            f"in the previous period of the same length."})
    if f["channels"]:
        top = f["channels"][0]
        out.append({"kind": "trend", "title": f"{top['channel']} is the main traffic source",
                    "text": f"{top['share_pct']}% of visits came from {top['channel'].lower()} traffic."})
    devs = {d["device"].lower(): d for d in f["devices"]}
    if "mobile" in devs and "desktop" in devs and devs["mobile"]["sessions"] >= 5:
        m, d = devs["mobile"]["bounce_rate"], devs["desktop"]["bounce_rate"]
        if m - d >= 15:
            out.append({"kind": "warning", "title": "Mobile visitors leave more often",
                        "text": f"Mobile bounce rate is {m}% against {d}% on desktop. "
                                "Check the mobile layout of the main landing pages."})
    for p in f["top_pages"]:
        if p["bounce_rate"] is not None and p["bounce_rate"] >= 70 and p["views"] >= 10:
            out.append({"kind": "warning", "title": f"High bounce on {p['path']}",
                        "text": f"{p['bounce_rate']}% of visits that start on {p['path']} leave without "
                                "viewing another page. A clearer next step (button or link) may help."})
            break
    if f["frustration"]:
        fr = f["frustration"][0]
        out.append({"kind": "warning", "title": f"Users struggle on {fr['path']}",
                    "text": f"{fr['rage_clicks']} rage clicks, {fr['dead_clicks']} dead clicks and "
                            f"{fr['form_abandons']} abandoned forms. Watch a session replay of this page."})
    for fu in f["funnels"]:
        steps = fu["steps"]
        if len(steps) >= 2 and steps[0]["sessions"]:
            worst = max(range(1, len(steps)),
                        key=lambda i: steps[i - 1]["sessions"] - steps[i]["sessions"])
            out.append({"kind": "tip", "title": f"Funnel '{fu['name']}': biggest drop before '{steps[worst]['step']}'",
                        "text": f"{steps[worst - 1]['sessions']} visits reached '{steps[worst - 1]['step']}' "
                                f"but only {steps[worst]['sessions']} reached '{steps[worst]['step']}'. "
                                f"Overall conversion: {steps[-1]['conversion_pct']}%."})
    for a in f["anomalies"][-3:]:
        day = _nice_date(a["date"])
        ratio = (a["pageviews"] / a["expected"]) if a["expected"] else None
        how = (f"about {ratio:.1f}x the usual" if ratio and ratio >= 1 else "well below the usual") if ratio else "far from normal"
        out.append({"kind": "alert", "title": f"Unusual {a['direction']} on {day}",
                    "text": f"{a['pageviews']} page views, {how} {a['expected']} for this site "
                            f"(z-score {a['z_score']})."})
    return out


# ---------------- 3 + 4. Explain and check ----------------
def _numbers_in(obj) -> set[float]:
    return {float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", json.dumps(obj))}


def numbers_are_grounded(text: str, facts: dict) -> bool:
    allowed = _numbers_in(facts)
    for raw in re.findall(r"\d+(?:\.\d+)?", text.replace(",", "")):
        n = float(raw)
        if n <= 10 or 1900 <= n <= 2100:      # list numbering, "3 actions", years
            continue
        if not any(abs(n - a) <= 0.51 or abs(n - abs(a)) <= 0.51 for a in allowed):
            return False
    return True


PROMPT = """You are zLens, an analytics assistant for the product team at zPROx.
Below are VERIFIED metrics for the website "{site}" as JSON. Rules:
- Use ONLY numbers that appear in the JSON. Never estimate, calculate new numbers or invent data.
- If "enough_data" is false, say clearly that the sample is small.
- Write for a busy manager: plain English, no jargon.
{task}

METRICS JSON:
{facts}"""

SUMMARY_TASK = """Write:
1. A 2-3 sentence summary of how the site is doing.
2. Exactly 3 suggested actions, each one sentence, each tied to a number in the JSON.
Format as: SUMMARY: <text> then ACTIONS: - <action> - <action> - <action>"""


_last_error = {"text": ""}


def _call_gemini(prompt: str) -> str | None:
    """Returns Gemini's text, or None. The reason for a failure is kept in _last_error and printed."""
    if not GEMINI_API_KEY:
        _last_error["text"] = "no GEMINI_API_KEY in .env (restart the backend after adding it)"
        return None
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
    try:
        r = httpx.post(url, headers={"x-goog-api-key": GEMINI_API_KEY}, timeout=25,
                       json={"contents": [{"parts": [{"text": prompt}]}],
                             "generationConfig": {"temperature": 0.2, "maxOutputTokens": 8192}})
        if r.status_code != 200:
            msg = r.json().get("error", {}).get("message", r.text[:200]) if r.headers.get("content-type", "").startswith("application/json") else r.text[:200]
            _last_error["text"] = f"Gemini error {r.status_code} for model '{GEMINI_MODEL}': {msg}"
            print("[zLens AI]", _last_error["text"])
            return None
        return r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
    except (httpx.HTTPError, KeyError, IndexError, ValueError) as e:
        _last_error["text"] = f"could not reach Gemini ({type(e).__name__})"
        print("[zLens AI]", _last_error["text"])
        return None


def site_insights(db: Session, site: Website, rng: DateRange) -> dict:
    facts = build_facts(db, site, rng)
    key = hashlib.sha256(json.dumps([site.id, facts], sort_keys=True, default=str).encode()).hexdigest()
    if key in _cache and time.time() - _cache[key][0] < 600:
        return _cache[key][1]

    rules = rule_insights(facts)
    ai_text, source, note = None, "rules", None
    raw = _call_gemini(PROMPT.format(site=site.name, task=SUMMARY_TASK, facts=json.dumps(facts, default=str)))
    if raw is None:
        note = f"AI text unavailable ({_last_error['text']}). Showing rule-based insights."
    elif numbers_are_grounded(raw, facts):
        ai_text, source = raw, "gemini"
    else:
        note = "The AI answer contained a number not in the verified metrics, so it was rejected."

    result = {"source": source, "ai_text": ai_text, "note": note, "insights": rules,
              "anomalies": facts["anomalies"], "facts": facts}
    if source == "gemini":          # only cache real AI answers, so a fixed key works at once
        _cache[key] = (time.time(), result)
    return result


def ask(db: Session, site: Website, rng: DateRange, question: str) -> dict:
    facts = build_facts(db, site, rng)
    task = f'Answer this question in at most 5 sentences: "{question}". If the JSON cannot answer it, say what data is missing.'
    raw = _call_gemini(PROMPT.format(site=site.name, task=task, facts=json.dumps(facts, default=str)))
    if raw and numbers_are_grounded(raw, facts):
        return {"source": "gemini", "answer": raw}
    # Fallback: pick the rule findings that match words in the question.
    q = question.lower()
    words = {"source": ["source", "traffic", "channel", "come from", "google", "social"],
             "device": ["mobile", "device", "desktop", "phone"],
             "page": ["page", "bounce", "leave", "exit"],
             "funnel": ["funnel", "enroll", "convert", "conversion", "drop"],
             "frustration": ["struggle", "rage", "click", "frustrat", "problem"]}
    rules = rule_insights(facts)
    asked = [w for ws in words.values() for w in ws if w in q]
    picked = [r for r in rules if any(w in (r["title"] + " " + r["text"]).lower() for w in asked)]
    chosen = picked or rules[:3]
    answer = " ".join(f"{r['title']}: {r['text']}" for r in chosen[:3]) or "There is no data for this period yet."
    return {"source": "rules", "answer": answer}

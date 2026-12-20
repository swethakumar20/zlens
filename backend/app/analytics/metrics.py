"""
metrics.py - the core metrics from the assignment PDF, with ONE written definition each.

Page views      = number of pageview events
Unique visitors = number of different visitor IDs that viewed a page
Sessions        = number of visits that started in the date range
                  (a visit ends after 30 minutes without activity - decided by the tracker)
Bounce rate     = visits with exactly one page view / all visits x 100
Avg time on page= mean active time from page_leave events (capped at 30 min per page,
                  so a tab left open overnight does not distort the average)
Pages / session = page views / sessions

compute_kpis() is a pure function (DataFrames in, numbers out), so it is unit-tested
with small hand-made datasets in tests/test_metrics.py.
"""
import pandas as pd
from sqlalchemy.orm import Session

from ..models import Website
from ..utils.dates import DateRange
from ..utils.geo import country_name
from .data import all_buckets, events_df, local_bucket, sessions_df

MAX_PAGE_TIME_MS = 30 * 60 * 1000


def compute_kpis(sessions: pd.DataFrame, pageviews: pd.DataFrame, leaves: pd.DataFrame) -> dict:
    n_sessions = int(len(sessions))
    n_pageviews = int(len(pageviews))
    if n_pageviews:
        visitors = int(pageviews["visitor_id"].nunique())
    else:
        visitors = int(sessions["visitor_id"].nunique()) if n_sessions else 0

    with_pv = sessions[sessions["pageviews"] >= 1] if n_sessions else sessions
    bounce = float((with_pv["pageviews"] == 1).mean() * 100) if len(with_pv) else 0.0

    if len(leaves) and leaves["duration_ms"].notna().any():
        avg_time = float(leaves["duration_ms"].dropna().clip(upper=MAX_PAGE_TIME_MS).mean() / 1000)
    else:
        avg_time = 0.0

    return {
        "pageviews": n_pageviews,
        "visitors": visitors,
        "sessions": n_sessions,
        "bounce_rate": round(bounce, 1),
        "avg_time_on_page": round(avg_time, 1),
        "pages_per_session": round(n_pageviews / n_sessions, 2) if n_sessions else 0.0,
    }


def pct_change(cur: float, prev: float) -> float | None:
    if not prev:
        return None
    return round((cur - prev) / prev * 100, 1)


def _load_core(db: Session, site_id: int, rng: DateRange):
    s = sessions_df(db, site_id, rng)
    pv = events_df(db, site_id, rng, ["pageview"], ["session_id", "visitor_id", "ts", "path", "title"])
    lv = events_df(db, site_id, rng, ["page_leave"], ["path", "duration_ms"])
    return s, pv, lv


def kpis_for(db: Session, site_id: int, rng: DateRange) -> dict:
    s, pv, lv = _load_core(db, site_id, rng)
    return compute_kpis(s, pv, lv)


def overview(db: Session, site: Website, rng: DateRange) -> dict:
    s, pv, lv = _load_core(db, site.id, rng)
    cur = compute_kpis(s, pv, lv)
    prev = kpis_for(db, site.id, rng.previous())
    changes = {k: pct_change(cur[k], prev[k]) for k in cur}

    buckets = all_buckets(rng)
    series = pd.DataFrame({"bucket": buckets})
    if len(pv):
        pv = pv.assign(bucket=local_bucket(pv["ts"], rng))
        g = pv.groupby("bucket").agg(pageviews=("ts", "size"), visitors=("visitor_id", "nunique"))
        series = series.merge(g, on="bucket", how="left")
    if len(s):
        s2 = s.assign(bucket=local_bucket(s["started_at"], rng))
        g2 = s2.groupby("bucket").agg(sessions=("id", "size"))
        series = series.merge(g2, on="bucket", how="left")
    for c in ("pageviews", "visitors", "sessions"):
        if c not in series:
            series[c] = 0
    series = series.fillna(0)

    top_pages = []
    if len(pv):
        tp = pv.groupby("path").size().sort_values(ascending=False).head(5)
        top_pages = [{"path": p, "views": int(v)} for p, v in tp.items()]
    top_sources = []
    if len(s):
        ts = s.groupby("source").size().sort_values(ascending=False)
        top_sources = [{"source": k, "sessions": int(v)} for k, v in ts.items()]

    return {
        "kpis": cur,
        "previous": prev,
        "changes": changes,
        "series": [
            {"bucket": r.bucket, "pageviews": int(r.pageviews), "visitors": int(r.visitors), "sessions": int(r.sessions)}
            for r in series.itertuples()
        ],
        "top_pages": top_pages,
        "top_sources": top_sources,
        "simulated_share": round(float(s["simulated"].mean() * 100), 1) if len(s) else 0.0,
        "granularity": "hour" if rng.days == 1 else "day",
    }


def pages(db: Session, site: Website, rng: DateRange) -> list[dict]:
    s, pv, lv = _load_core(db, site.id, rng)
    if not len(pv):
        return []
    sc = events_df(db, site.id, rng, ["scroll"], ["path", "scroll_pct"])

    g = pv.groupby("path").agg(views=("ts", "size"), visitors=("visitor_id", "nunique"), title=("title", "last"))
    if len(lv):
        g = g.join(lv.assign(d=lv["duration_ms"].clip(upper=MAX_PAGE_TIME_MS))
                   .groupby("path")["d"].mean().rename("avg_time_ms"))
    if len(sc):
        g = g.join(sc.groupby("path")["scroll_pct"].mean().rename("avg_scroll"))
    if len(s):
        entries = s.groupby("entry_path").size().rename("entries")
        bounces = s[s["pageviews"] == 1].groupby("entry_path").size().rename("bounces")
        exits = s.groupby("exit_path").size().rename("exits")
        g = g.join(entries).join(bounces).join(exits)

    for c in ("avg_time_ms", "avg_scroll", "entries", "bounces", "exits"):
        if c not in g:
            g[c] = float("nan")
    g[["entries", "bounces", "exits"]] = g[["entries", "bounces", "exits"]].fillna(0)

    out = []
    for path, r in g.sort_values("views", ascending=False).iterrows():
        out.append({
            "path": path,
            "title": r["title"] or "",
            "views": int(r["views"]),
            "visitors": int(r["visitors"]),
            "avg_time": round(float(r["avg_time_ms"]) / 1000, 1) if pd.notna(r["avg_time_ms"]) else 0.0,
            "avg_scroll": int(round(float(r["avg_scroll"]))) if pd.notna(r["avg_scroll"]) else None,
            "entries": int(r["entries"]),
            "bounce_rate": round(float(r["bounces"] / r["entries"] * 100), 1) if r["entries"] else None,
            "exit_rate": round(float(r["exits"] / r["views"] * 100), 1),
        })
    return out


def _breakdown(s: pd.DataFrame, col: str, label=None, limit: int = 20) -> list[dict]:
    if not len(s):
        return []
    g = s.groupby(col).agg(
        sessions=("id", "size"), visitors=("visitor_id", "nunique"),
        bounces=("pageviews", lambda x: int((x == 1).sum())),
    ).sort_values("sessions", ascending=False).head(limit)
    total = int(len(s))
    return [{
        "key": k, "label": label(k) if label else (k or "Unknown"),
        "sessions": int(r.sessions), "visitors": int(r.visitors),
        "share": round(r.sessions / total * 100, 1),
        "bounce_rate": round(r.bounces / r.sessions * 100, 1) if r.sessions else 0.0,
    } for k, r in g.iterrows()]


def sources(db: Session, site: Website, rng: DateRange) -> dict:
    s = sessions_df(db, site.id, rng)
    refs = s[s["referrer_domain"] != ""] if len(s) else s
    camps = s[(s["utm_source"] != "") | (s["utm_campaign"] != "")] if len(s) else s
    campaigns = []
    if len(camps):
        g = camps.groupby(["utm_source", "utm_medium", "utm_campaign"]).agg(
            sessions=("id", "size"), visitors=("visitor_id", "nunique"),
            pages=("pageviews", "mean")).sort_values("sessions", ascending=False)
        campaigns = [{"utm_source": a, "utm_medium": b, "utm_campaign": c, "sessions": int(r.sessions),
                      "visitors": int(r.visitors), "pages_per_session": round(float(r.pages), 2)}
                     for (a, b, c), r in g.iterrows()]
    return {
        "channels": _breakdown(s, "source", label=lambda k: k.capitalize()),
        "referrers": _breakdown(refs, "referrer_domain"),
        "campaigns": campaigns,
    }


def audience(db: Session, site: Website, rng: DateRange) -> dict:
    s = sessions_df(db, site.id, rng)
    return {
        "devices": _breakdown(s, "device", label=lambda k: k.capitalize()),
        "browsers": _breakdown(s, "browser"),
        "os": _breakdown(s, "os"),
        "countries": _breakdown(s, "country", label=country_name, limit=50),
    }

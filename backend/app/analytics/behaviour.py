"""
behaviour.py - what visitors DO on a page: clicks, scrolling, events, funnels, frustration.

Heatmap      : every click's position (x as % of page width, y in px) for one page
Scroll depth : deepest point each page view reached -> % of views reaching 25/50/75/100%
Funnel       : how many visits complete step 1, then step 2, ... in that order
Frustration  : rage clicks (3+ fast clicks in one spot), dead clicks (clicks on things that
               are not clickable), abandoned forms and JS errors, per 100 page views
"""
from datetime import timedelta

import pandas as pd
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import Event, Recording, VisitSession, Website, utcnow
from ..utils.dates import DateRange
from ..utils.geo import country_name
from ..utils.labels import friendly_label
from .data import events_df, sessions_df

CLICK_TYPES = ["click", "rage_click", "dead_click"]


# ---------------- Heatmap ----------------
def heatmap(db: Session, site: Website, rng: DateRange, path: str | None) -> dict:
    counts = events_df(db, site.id, rng, ["click"], ["path"])
    pages = []
    if len(counts):
        pages = [{"path": p, "clicks": int(c)} for p, c in counts.groupby("path").size()
                 .sort_values(ascending=False).head(30).items()]
    if not path:
        path = pages[0]["path"] if pages else "/"

    clicks = events_df(db, site.id, rng, CLICK_TYPES, ["type", "path", "x", "y", "page_w", "page_h", "element", "text", "url"])
    clicks = clicks[(clicks["path"] == path) & clicks["x"].notna()] if len(clicks) else clicks
    moves = events_df(db, site.id, rng, ["mouse_move"], ["path", "props", "page_h"])
    moves = moves[moves["path"] == path] if len(moves) else moves

    points = [{"x": round(float(r.x), 2), "y": round(float(r.y), 1), "t": r.type}
              for r in clicks.head(5000).itertuples()] if len(clicks) else []
    move_points = []
    for props in (moves["props"] if len(moves) else []):
        for pt in (props or {}).get("pts", [])[:300]:
            if isinstance(pt, list) and len(pt) == 2:
                move_points.append({"x": pt[0], "y": pt[1]})
            if len(move_points) >= 20000:
                break

    pv = events_df(db, site.id, rng, ["pageview"], ["path", "url"])
    pv = pv[(pv["path"] == path) & (pv["url"] != "")] if len(pv) else pv   # simulated visits have no URL
    page_url = pv["url"].iloc[-1] if len(pv) else ""
    page_h = int(clicks["page_h"].dropna().median()) if len(clicks) and clicks["page_h"].notna().any() else 1500

    top_elements = []
    if len(clicks):
        te = clicks.assign(label=[friendly_label(t, e) for t, e in zip(clicks["text"], clicks["element"])])
        top_elements = [{"element": k, "clicks": int(v)} for k, v in
                        te.groupby("label").size().sort_values(ascending=False).head(12).items()]

    return {
        "path": path, "page_url": page_url, "page_height": page_h, "pages": pages,
        "clicks": points, "moves": move_points, "top_elements": top_elements,
        "total_clicks": len(points),
        "rage_clicks": int((clicks["type"] == "rage_click").sum()) if len(clicks) else 0,
        "dead_clicks": int((clicks["type"] == "dead_click").sum()) if len(clicks) else 0,
    }


# ---------------- Scroll depth ----------------
def scroll_reach(depths: pd.Series) -> dict:
    """Pure function: list of max scroll % per page view -> share reaching each mark."""
    n = len(depths)
    if not n:
        return {"25": 0.0, "50": 0.0, "75": 0.0, "100": 0.0}
    return {str(m): round(float((depths >= (m if m < 100 else 95)).mean() * 100), 1) for m in (25, 50, 75, 100)}


def scroll(db: Session, site: Website, rng: DateRange) -> dict:
    sc = events_df(db, site.id, rng, ["scroll"], ["path", "scroll_pct"])
    if not len(sc):
        return {"overall": scroll_reach(pd.Series(dtype=float)), "pages": [], "views": 0}
    pages = []
    for path, grp in sc.groupby("path"):
        pages.append({"path": path, "views": int(len(grp)), "avg_depth": round(float(grp["scroll_pct"].mean()), 0),
                      "reach": scroll_reach(grp["scroll_pct"])})
    pages.sort(key=lambda p: p["views"], reverse=True)
    return {"overall": scroll_reach(sc["scroll_pct"]), "pages": pages[:30], "views": int(len(sc)),
            "avg_depth": round(float(sc["scroll_pct"].mean()), 0)}


# ---------------- Custom events ----------------
def events_summary(db: Session, site: Website, rng: DateRange) -> dict:
    ev = events_df(db, site.id, rng, ["custom", "form_submit", "form_abandon", "form_start"],
                   ["type", "name", "session_id", "path"])
    out = {"custom": [], "forms": []}
    if len(ev):
        cu = ev[ev["type"] == "custom"]
        if len(cu):
            g = cu.groupby("name").agg(count=("type", "size"), sessions=("session_id", "nunique"))
            out["custom"] = [{"name": k, "count": int(r["count"]), "sessions": int(r["sessions"])}
                             for k, r in g.sort_values("count", ascending=False).iterrows()]
        fo = ev[ev["type"] != "custom"]
        if len(fo):
            p = fo.pivot_table(index="name", columns="type", values="session_id", aggfunc="nunique", fill_value=0)
            for name, r in p.iterrows():
                started = int(r.get("form_start", 0))
                submitted = int(r.get("form_submit", 0))
                abandoned = int(r.get("form_abandon", 0))
                out["forms"].append({
                    "name": name or "(unnamed form)", "started": started, "submitted": submitted,
                    "abandoned": abandoned,
                    "completion_rate": round(submitted / started * 100, 1) if started else None,
                })
    clicks = events_df(db, site.id, rng, ["click"], ["element", "text"])
    out["top_clicks"] = []
    if len(clicks):
        lab = pd.Series([friendly_label(t, e) for t, e in zip(clicks["text"], clicks["element"])])
        out["top_clicks"] = [{"element": k, "clicks": int(v)} for k, v in lab.value_counts().head(15).items()]
    return out


# ---------------- Funnels ----------------
def compute_funnel(steps: list[dict], ev: pd.DataFrame) -> list[dict]:
    """
    Pure function. ev has columns session_id, ts, type, path, name.
    A visit reaches step N only if it completed steps 1..N-1 earlier, in that order.
    """
    reached = [0] * len(steps)
    if len(ev):
        for _, grp in ev.sort_values("ts").groupby("session_id"):
            i = 0
            for r in grp.itertuples():
                if i >= len(steps):
                    break
                st = steps[i]
                if (st["type"] == "page" and r.type == "pageview" and r.path == st["value"]) or \
                   (st["type"] == "event" and r.type in ("custom", "form_submit") and r.name == st["value"]):
                    i += 1
            for k in range(i):
                reached[k] += 1
    first = reached[0] if reached else 0
    out = []
    for k, st in enumerate(steps):
        prev = reached[k - 1] if k else reached[0]
        out.append({
            "label": st.get("label") or st["value"], "type": st["type"], "value": st["value"],
            "sessions": reached[k],
            "conversion": round(reached[k] / first * 100, 1) if first else 0.0,
            "drop_off": round((prev - reached[k]) / prev * 100, 1) if (k and prev) else 0.0,
        })
    return out


def funnel(db: Session, site: Website, rng: DateRange, steps: list[dict]) -> list[dict]:
    ev = events_df(db, site.id, rng, ["pageview", "custom", "form_submit"], ["session_id", "ts", "type", "path", "name"])
    return compute_funnel(steps, ev)


# ---------------- Frustration ----------------
def frustration(db: Session, site: Website, rng: DateRange) -> dict:
    ev = events_df(db, site.id, rng, ["pageview", "rage_click", "dead_click", "form_abandon", "error"],
                   ["type", "path", "session_id"])
    if not len(ev):
        return {"pages": [], "sessions": []}
    p = ev.pivot_table(index="path", columns="type", values="session_id", aggfunc="size", fill_value=0)
    for c in ("pageview", "rage_click", "dead_click", "form_abandon", "error"):
        if c not in p:
            p[c] = 0
    p = p[p["pageview"] > 0]
    # Weighted score per 100 page views: rage clicks hurt most, then abandoned forms and errors.
    p["score"] = (3 * p["rage_click"] + p["dead_click"] + 2 * p["form_abandon"] + 2 * p["error"]) / p["pageview"] * 100
    pages = [{"path": k, "views": int(r["pageview"]), "rage_clicks": int(r["rage_click"]),
              "dead_clicks": int(r["dead_click"]), "form_abandons": int(r["form_abandon"]),
              "errors": int(r["error"]), "score": round(float(r["score"]), 1)}
             for k, r in p.sort_values("score", ascending=False).iterrows() if r["score"] > 0]

    bad = ev[ev["type"].isin(["rage_click", "dead_click", "form_abandon", "error"])]
    sess = []
    if len(bad):
        g = bad.groupby("session_id").size().sort_values(ascending=False).head(20)
        rec = {r[0]: r[1] for r in db.execute(select(VisitSession.id, VisitSession.has_recording)
                                               .where(VisitSession.id.in_(list(g.index)))).all()}
        sess = [{"session_id": k, "signals": int(v), "has_recording": bool(rec.get(k))} for k, v in g.items()]
    return {"pages": pages[:20], "sessions": sess}


# ---------------- Recordings ----------------
def recordings_list(db: Session, site: Website, rng: DateRange) -> list[dict]:
    s = sessions_df(db, site.id, rng)
    if not len(s):
        return []
    s = s[s["has_recording"]].sort_values("started_at", ascending=False).head(100)
    if not len(s):
        return []
    bad = events_df(db, site.id, rng, ["rage_click", "dead_click", "error"], ["session_id", "type"])
    flags = bad.groupby(["session_id", "type"]).size().unstack(fill_value=0) if len(bad) else pd.DataFrame()
    out = []
    for r in s.itertuples():
        f = flags.loc[r.id] if len(flags) and r.id in flags.index else {}
        out.append({
            "session_id": r.id, "started_at": r.started_at.isoformat() + "Z",
            "duration_s": int((r.last_seen_at - r.started_at).total_seconds()),
            "pageviews": int(r.pageviews), "entry_path": r.entry_path, "device": r.device,
            "browser": r.browser, "country": country_name(r.country), "source": r.source,
            "rage_clicks": int(f.get("rage_click", 0)) if len(f) else 0,
            "dead_clicks": int(f.get("dead_click", 0)) if len(f) else 0,
        })
    return out


def recording_detail(db: Session, site: Website, session_id: str) -> dict | None:
    visit = db.get(VisitSession, session_id)
    if visit is None or visit.website_id != site.id:
        return None
    chunks = db.scalars(select(Recording).where(Recording.session_id == session_id, Recording.website_id == site.id)
                        .order_by(Recording.seq, Recording.id)).all()
    events = [e for c in chunks for e in (c.data or [])]
    events.sort(key=lambda e: e.get("timestamp", 0) if isinstance(e, dict) else 0)
    pages = db.execute(select(Event.ts, Event.path).where(Event.session_id == session_id, Event.type == "pageview")
                       .order_by(Event.ts)).all()
    return {
        "session_id": session_id, "events": events,
        "meta": {"device": visit.device, "browser": visit.browser, "os": visit.os,
                 "country": country_name(visit.country), "source": visit.source,
                 "started_at": visit.started_at.isoformat() + "Z",
                 "pages": [{"ts": t.isoformat() + "Z", "path": p} for t, p in pages]},
    }


# ---------------- Realtime ----------------
def realtime(db: Session, site: Website) -> dict:
    now = utcnow()
    since = now - timedelta(minutes=5)
    active = db.execute(select(VisitSession.id, VisitSession.visitor_id, VisitSession.exit_path,
                               VisitSession.device, VisitSession.country)
                        .where(VisitSession.website_id == site.id, VisitSession.last_seen_at >= since)).all()
    recent = db.execute(select(Event.ts, Event.type, Event.path, Event.name, Event.text, Event.element, Event.session_id)
                        .where(Event.website_id == site.id, Event.ts >= now - timedelta(minutes=30),
                               Event.type != "mouse_move")
                        .order_by(Event.ts.desc()).limit(40)).all()
    per_min = db.execute(select(Event.ts).where(Event.website_id == site.id, Event.type == "pageview",
                                                Event.ts >= now - timedelta(minutes=30))).scalars().all()
    minutes = [0] * 30
    for t in per_min:
        idx = 29 - int((now - t).total_seconds() // 60)
        if 0 <= idx < 30:
            minutes[idx] += 1
    pages = pd.Series([a.exit_path for a in active]).value_counts().head(8) if active else pd.Series(dtype=int)
    return {
        "active_visitors": len({a.visitor_id for a in active}),
        "active_sessions": len(active),
        "active_pages": [{"path": k, "visitors": int(v)} for k, v in pages.items()],
        "pageviews_per_minute": minutes,
        "recent_events": [{"ts": r.ts.isoformat() + "Z", "type": r.type, "path": r.path,
                           "detail": r.name or friendly_label(r.text, r.element)} for r in recent],
    }


def last_event_time(db: Session, site_id: int):
    return db.scalar(select(func.max(Event.ts)).where(Event.website_id == site_id))

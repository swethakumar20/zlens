"""
data.py - loads sessions and events for one website and one date range into pandas DataFrames.

SQL does the filtering (website + dates + event types, using the indexes);
pandas then does the grouping and calculations, which is easy to read, test and explain.
At very large scale the grouping would move into SQL, but the formulas stay the same.
"""
import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Event, VisitSession
from ..utils.dates import DateRange

SESSION_COLS = [
    "id", "visitor_id", "started_at", "last_seen_at", "pageviews", "event_count", "entry_path",
    "exit_path", "source", "referrer_domain", "utm_source", "utm_medium", "utm_campaign",
    "device", "browser", "os", "country", "has_recording", "simulated",
]


def sessions_df(db: Session, site_id: int, rng: DateRange) -> pd.DataFrame:
    cols = [getattr(VisitSession, c) for c in SESSION_COLS]
    rows = db.execute(
        select(*cols).where(
            VisitSession.website_id == site_id,
            VisitSession.started_at >= rng.start,
            VisitSession.started_at < rng.end,
        )
    ).all()
    return pd.DataFrame(rows, columns=SESSION_COLS)


def events_df(db: Session, site_id: int, rng: DateRange, types: list[str], cols: list[str]) -> pd.DataFrame:
    sel = [getattr(Event, c) for c in cols]
    rows = db.execute(
        select(*sel).where(
            Event.website_id == site_id,
            Event.type.in_(types),
            Event.ts >= rng.start,
            Event.ts < rng.end,
        )
    ).all()
    return pd.DataFrame(rows, columns=cols)


def local_bucket(ts: pd.Series, rng: DateRange) -> pd.Series:
    """Label each UTC time with the user's local day ("2026-12-19"), or hour ("14:00") for 1-day ranges."""
    local = pd.to_datetime(ts) + pd.Timedelta(minutes=rng.tz_minutes)
    if rng.days == 1:
        return local.dt.strftime("%H:00")
    return local.dt.strftime("%Y-%m-%d")


def all_buckets(rng: DateRange) -> list[str]:
    if rng.days == 1:
        return [f"{h:02d}:00" for h in range(24)]
    first_local = pd.Timestamp(rng.start) + pd.Timedelta(minutes=rng.tz_minutes)
    return [(first_local + pd.Timedelta(days=i)).strftime("%Y-%m-%d") for i in range(rng.days)]

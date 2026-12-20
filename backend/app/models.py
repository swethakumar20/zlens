"""
models.py - the database tables.

users      1 ──< websites   (one login owns many websites)
websites   1 ──< sessions   (one visit = one session)
sessions   1 ──< events     (every page view, click, scroll... is one event row)
sessions   1 ──< recordings (session replay data, in chunks)
websites   1 ──< funnels    (saved funnel definitions)
"""
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Index, Integer, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

# JSON on SQLite, the faster JSONB on PostgreSQL.
JSONType = JSON().with_variant(JSONB(), "postgresql")


def utcnow() -> datetime:
    """Current time in UTC, stored without timezone info (all times in zLens are UTC)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    websites: Mapped[list["Website"]] = relationship(back_populates="owner", cascade="all, delete-orphan")


class Website(Base):
    __tablename__ = "websites"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    # Domain allowed to send events, e.g. "zverse.vercel.app". Empty = accept any domain.
    domain: Mapped[str] = mapped_column(String(255), default="")
    # The public ID that goes in the snippet, e.g. "ZL-8F3K2A9Q".
    tracking_id: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    record_sessions: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    owner: Mapped[User] = relationship(back_populates="websites")


class VisitSession(Base):
    """One visit. Named VisitSession so it is not confused with a database session."""
    __tablename__ = "sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # random ID made by the tracker
    website_id: Mapped[int] = mapped_column(ForeignKey("websites.id", ondelete="CASCADE"), index=True)
    visitor_id: Mapped[str] = mapped_column(String(64), index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    pageviews: Mapped[int] = mapped_column(Integer, default=0)
    event_count: Mapped[int] = mapped_column(Integer, default=0)
    entry_path: Mapped[str] = mapped_column(String(500), default="")
    exit_path: Mapped[str] = mapped_column(String(500), default="")
    # Acquisition
    source: Mapped[str] = mapped_column(String(20), default="direct")  # direct/search/social/referral/campaign
    referrer_domain: Mapped[str] = mapped_column(String(255), default="")
    utm_source: Mapped[str] = mapped_column(String(120), default="")
    utm_medium: Mapped[str] = mapped_column(String(120), default="")
    utm_campaign: Mapped[str] = mapped_column(String(120), default="")
    # Technology and location
    device: Mapped[str] = mapped_column(String(20), default="desktop")
    browser: Mapped[str] = mapped_column(String(40), default="Other")
    os: Mapped[str] = mapped_column(String(40), default="Other")
    country: Mapped[str] = mapped_column(String(2), default="")  # ISO code, e.g. "IN"
    screen_w: Mapped[int] = mapped_column(Integer, default=0)
    has_recording: Mapped[bool] = mapped_column(Boolean, default=False)
    simulated: Mapped[bool] = mapped_column(Boolean, default=False)  # True only for generated demo data

    __table_args__ = (Index("ix_sessions_site_started", "website_id", "started_at"),)


class Event(Base):
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    website_id: Mapped[int] = mapped_column(ForeignKey("websites.id", ondelete="CASCADE"))
    session_id: Mapped[str] = mapped_column(String(64), index=True)
    visitor_id: Mapped[str] = mapped_column(String(64))
    type: Mapped[str] = mapped_column(String(30))  # pageview, click, scroll, page_leave, ...
    ts: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    path: Mapped[str] = mapped_column(String(500), default="")
    url: Mapped[str] = mapped_column(String(1000), default="")
    title: Mapped[str] = mapped_column(String(300), default="")
    # Position data (clicks, mouse): x as % of page width, y in px from the top of the page
    x: Mapped[float | None] = mapped_column(Float, nullable=True)
    y: Mapped[float | None] = mapped_column(Float, nullable=True)
    page_w: Mapped[int | None] = mapped_column(Integer, nullable=True)
    page_h: Mapped[int | None] = mapped_column(Integer, nullable=True)
    scroll_pct: Mapped[int | None] = mapped_column(Integer, nullable=True)
    duration_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    element: Mapped[str] = mapped_column(String(300), default="")  # e.g. "button#enroll-btn"
    text: Mapped[str] = mapped_column(String(200), default="")     # visible text of the element
    name: Mapped[str] = mapped_column(String(120), default="")     # custom event / form name
    props: Mapped[dict] = mapped_column(JSONType, default=dict)

    __table_args__ = (
        Index("ix_events_site_ts", "website_id", "ts"),
        Index("ix_events_site_type_ts", "website_id", "type", "ts"),
    )


class Recording(Base):
    __tablename__ = "recordings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    website_id: Mapped[int] = mapped_column(ForeignKey("websites.id", ondelete="CASCADE"), index=True)
    session_id: Mapped[str] = mapped_column(String(64), index=True)
    seq: Mapped[int] = mapped_column(Integer, default=0)
    ts: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    data: Mapped[list] = mapped_column(JSONType, default=list)  # list of rrweb events


class Funnel(Base):
    __tablename__ = "funnels"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    website_id: Mapped[int] = mapped_column(ForeignKey("websites.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    # [{"type": "page", "value": "/courses"}, {"type": "event", "value": "enroll_click"}, ...]
    steps: Mapped[list] = mapped_column(JSONType, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


__all__ = ["User", "Website", "VisitSession", "Event", "Recording", "Funnel", "utcnow"]

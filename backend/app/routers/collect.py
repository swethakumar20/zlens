"""
collect.py - the ingestion endpoint. Every tracked website sends its events here.

Flow for one request:
  1. Read the JSON body and validate it with Pydantic       (bad shape  -> 400)
  2. Find the website by its tracking ID                     (unknown ID -> 400)
  3. Check the request comes from that website's domain      (wrong site -> 403)
  4. Drop bots                                               (-> 202, nothing stored)
  5. Create or update the visit (session): source, device, browser, country
  6. Store every event as a row
"""
import json
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Event, Recording, VisitSession, Website, utcnow
from ..schemas import CollectIn, RecordingIn
from ..utils.geo import country_from_request
from ..utils.labels import clean_path
from ..utils.traffic_source import classify_source
from ..utils.user_agent import is_bot, parse_user_agent

router = APIRouter(prefix="/api/collect", tags=["Collect (used by zlens.js)"])

ALLOWED_TYPES = {
    "pageview", "page_leave", "click", "rage_click", "dead_click", "mouse_move", "scroll",
    "form_start", "form_submit", "form_abandon", "custom", "error", "performance",
}
MAX_BODY_BYTES = 512_000
MAX_RECORDING_BYTES = 2_000_000


def _read_json(raw: bytes, limit: int) -> dict:
    # The tracker sends text/plain (so browsers skip the extra CORS "preflight" request),
    # so we parse the JSON ourselves instead of letting FastAPI do it.
    if len(raw) > limit:
        raise HTTPException(413, "Payload too large")
    try:
        return json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise HTTPException(400, "Body must be JSON")


def _find_site(db: Session, tracking_id: str) -> Website:
    site = db.scalar(select(Website).where(Website.tracking_id == tracking_id))
    if site is None:
        raise HTTPException(400, "Unknown tracking ID")
    return site


def _check_origin(site: Website, request: Request) -> None:
    """Only the registered domain (or localhost while developing) may send data for this site."""
    if not site.domain:
        return
    origin = request.headers.get("origin") or request.headers.get("referer") or ""
    host = (urlparse(origin).hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    if host in ("localhost", "127.0.0.1") or host == site.domain or host.endswith("." + site.domain):
        return
    raise HTTPException(403, "This tracking ID is not allowed on this domain")


def _clean_props(props: dict) -> dict:
    try:
        return props if len(json.dumps(props)) <= 4000 else {}
    except (TypeError, ValueError):
        return {}


def _event_time(client_ms: int | None, skew_ms: int, now: datetime) -> datetime:
    """Use the browser's time for each event, corrected by how wrong the browser's clock is."""
    if not client_ms:
        return now
    ts = datetime.fromtimestamp((client_ms + skew_ms) / 1000, tz=timezone.utc).replace(tzinfo=None)
    if ts > now or ts < now - timedelta(hours=24):
        return now
    return ts


@router.post("", status_code=204)
async def collect(request: Request, db: Session = Depends(get_db)):
    try:
        body = CollectIn.model_validate(_read_json(await request.body(), MAX_BODY_BYTES))
    except ValidationError as e:
        raise HTTPException(400, f"Invalid event batch: {e.errors()[0]['msg']}")

    site = _find_site(db, body.site)
    _check_origin(site, request)

    ua = request.headers.get("user-agent", "")
    if is_bot(ua):
        return Response(status_code=202)

    events = [e for e in body.events if e.type in ALLOWED_TYPES]
    if not events:
        return Response(status_code=204)
    for e in events:
        e.path = clean_path(e.path)          # "/courses.html" and "/courses" are the same page

    # Two batches for a brand-new visit can arrive at the same moment; the second insert
    # of the same session then fails. Roll back and try once more: by then the visit exists.
    for attempt in range(2):
        try:
            _store_batch(db, site, body, events, request, ua)
            db.commit()
            break
        except IntegrityError:
            db.rollback()
            if attempt:
                raise HTTPException(409, "Please retry")
    return Response(status_code=204)


def _store_batch(db: Session, site: Website, body: CollectIn, events: list, request: Request, ua: str) -> None:
    now = utcnow()
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    skew = (now_ms - body.now) if body.now else 0

    visit = db.get(VisitSession, body.s)
    if visit is not None and visit.website_id != site.id:
        raise HTTPException(400, "Session belongs to another website")

    if visit is None:
        first_pv = next((e for e in events if e.type == "pageview"), events[0])
        tech = parse_user_agent(ua)
        src = classify_source(first_pv.ref, first_pv.url)
        visit = VisitSession(
            id=body.s, website_id=site.id, visitor_id=body.v,
            started_at=_event_time(first_pv.t, skew, now), last_seen_at=now,
            pageviews=0, event_count=0,
            entry_path=first_pv.path, exit_path=first_pv.path,
            country=country_from_request(request.headers, body.tz),
            screen_w=max(0, min(body.sw, 10000)), **tech, **src,
        )
        db.add(visit)

    for e in events:
        ts = _event_time(e.t, skew, now)
        db.add(Event(
            website_id=site.id, session_id=body.s, visitor_id=body.v, type=e.type, ts=ts,
            path=e.path, url=e.url, title=e.title, x=e.x, y=e.y, page_w=e.pw, page_h=e.ph,
            scroll_pct=None if e.sp is None else max(0, min(100, e.sp)),
            duration_ms=None if e.d is None else max(0, min(e.d, 6 * 3600 * 1000)),
            element=e.el, text=e.txt, name=e.name, props=_clean_props(e.props),
        ))
        if e.type == "pageview":
            visit.pageviews += 1
            visit.exit_path = e.path
        visit.event_count += 1
        visit.last_seen_at = max(visit.last_seen_at, ts)


@router.post("/recording", status_code=204)
async def collect_recording(request: Request, db: Session = Depends(get_db)):
    try:
        body = RecordingIn.model_validate(_read_json(await request.body(), MAX_RECORDING_BYTES))
    except ValidationError as e:
        raise HTTPException(400, f"Invalid recording chunk: {e.errors()[0]['msg']}")

    site = _find_site(db, body.site)
    _check_origin(site, request)
    if not site.record_sessions or is_bot(request.headers.get("user-agent", "")):
        return Response(status_code=202)

    visit = db.get(VisitSession, body.s)
    if visit is None or visit.website_id != site.id:
        # The page-view batch creates the session; a replay chunk alone is ignored.
        return Response(status_code=202)

    db.add(Recording(website_id=site.id, session_id=body.s, seq=body.seq, data=body.events))
    visit.has_recording = True
    db.commit()
    return Response(status_code=204)

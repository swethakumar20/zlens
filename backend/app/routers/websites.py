"""
websites.py - add a website, list my websites (for the site selector), get its snippet.
"""
import secrets
import string

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..auth import get_current_user, get_owned_website
from ..config import PUBLIC_API_URL
from ..database import get_db
from ..models import Event, User, VisitSession, Website
from ..schemas import WebsiteIn, WebsiteOut

router = APIRouter(prefix="/api/websites", tags=["Websites"])

ALPHABET = string.ascii_uppercase + string.digits


def new_tracking_id(db: Session) -> str:
    """Random, hard-to-guess public ID like ZL-8F3K2A9Q (retries in the rare case of a clash)."""
    while True:
        tid = "ZL-" + "".join(secrets.choice(ALPHABET) for _ in range(8))
        if not db.scalar(select(Website.id).where(Website.tracking_id == tid)):
            return tid


def api_base(request: Request) -> str:
    # Use PUBLIC_API_URL when set (production); otherwise the address this request came to.
    if PUBLIC_API_URL and "localhost" not in PUBLIC_API_URL:
        return PUBLIC_API_URL
    return str(request.base_url).rstrip("/")


def snippet_for(site: Website, base: str) -> str:
    return f'<script async src="{base}/zlens.js" data-site="{site.tracking_id}"></script>'


def to_out(site: Website, base: str, db: Session) -> WebsiteOut:
    # Only REAL visits count (simulated demo history must not make a site look installed).
    last = db.scalar(
        select(func.max(Event.ts))
        .join(VisitSession, VisitSession.id == Event.session_id)
        .where(Event.website_id == site.id, VisitSession.simulated.is_(False))
    )
    return WebsiteOut(
        id=site.id, name=site.name, domain=site.domain, tracking_id=site.tracking_id,
        record_sessions=site.record_sessions, snippet=snippet_for(site, base),
        last_event_at=last.isoformat() + "Z" if last else None,
    )


@router.get("", response_model=list[WebsiteOut])
def list_websites(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sites = db.scalars(select(Website).where(Website.user_id == user.id).order_by(Website.id)).all()
    base = api_base(request)
    return [to_out(s, base, db) for s in sites]


@router.post("", response_model=WebsiteOut, status_code=201)
def add_website(body: WebsiteIn, request: Request, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    site = Website(user_id=user.id, name=body.name.strip(), domain=body.domain,
                   record_sessions=body.record_sessions, tracking_id=new_tracking_id(db))
    db.add(site)
    db.commit()
    return to_out(site, api_base(request), db)


@router.get("/{site_id}", response_model=WebsiteOut)
def get_website(request: Request, site: Website = Depends(get_owned_website), db: Session = Depends(get_db)):
    return to_out(site, api_base(request), db)


@router.patch("/{site_id}", response_model=WebsiteOut)
def update_website(body: WebsiteIn, request: Request, site: Website = Depends(get_owned_website),
                   db: Session = Depends(get_db)):
    site.name, site.domain, site.record_sessions = body.name.strip(), body.domain, body.record_sessions
    db.commit()
    return to_out(site, api_base(request), db)


@router.delete("/{site_id}", status_code=204)
def delete_website(site: Website = Depends(get_owned_website), db: Session = Depends(get_db)):
    db.delete(site)
    db.commit()

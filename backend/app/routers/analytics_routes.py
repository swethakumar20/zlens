"""
analytics_routes.py - the endpoints the dashboard calls.

Every endpoint:
  - needs a valid login token          (get_current_user -> 401 otherwise)
  - checks the website belongs to you  (get_owned_website -> 404 otherwise)
  - takes the date filter: ?from=YYYY-MM-DD&to=YYYY-MM-DD&tz=<minutes from UTC>
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..ai import insights as ai
from ..analytics import behaviour, metrics
from ..auth import get_current_user, get_owned_website
from ..database import get_db
from ..models import Funnel, User, Website
from ..schemas import AskIn, FunnelIn
from ..utils.dates import DateRange, parse_range

router = APIRouter(prefix="/api", tags=["Analytics"])


def date_range(date_from: str | None = Query(None, alias="from"), date_to: str | None = Query(None, alias="to"),
               tz: int = Query(0)) -> DateRange:
    return parse_range(date_from, date_to, tz)


@router.get("/sites/{site_id}/overview")
def overview(site: Website = Depends(get_owned_website), rng: DateRange = Depends(date_range),
             db: Session = Depends(get_db)):
    return metrics.overview(db, site, rng)


@router.get("/sites/{site_id}/pages")
def pages(site: Website = Depends(get_owned_website), rng: DateRange = Depends(date_range),
          db: Session = Depends(get_db)):
    return metrics.pages(db, site, rng)


@router.get("/sites/{site_id}/sources")
def sources(site: Website = Depends(get_owned_website), rng: DateRange = Depends(date_range),
            db: Session = Depends(get_db)):
    return metrics.sources(db, site, rng)


@router.get("/sites/{site_id}/audience")
def audience(site: Website = Depends(get_owned_website), rng: DateRange = Depends(date_range),
             db: Session = Depends(get_db)):
    return metrics.audience(db, site, rng)


@router.get("/sites/{site_id}/realtime")
def realtime(site: Website = Depends(get_owned_website), db: Session = Depends(get_db)):
    return behaviour.realtime(db, site)


@router.get("/sites/{site_id}/heatmap")
def heatmap(path: str | None = None, site: Website = Depends(get_owned_website),
            rng: DateRange = Depends(date_range), db: Session = Depends(get_db)):
    return behaviour.heatmap(db, site, rng, path)


@router.get("/sites/{site_id}/scroll")
def scroll(site: Website = Depends(get_owned_website), rng: DateRange = Depends(date_range),
           db: Session = Depends(get_db)):
    return behaviour.scroll(db, site, rng)


@router.get("/sites/{site_id}/events")
def events(site: Website = Depends(get_owned_website), rng: DateRange = Depends(date_range),
           db: Session = Depends(get_db)):
    return behaviour.events_summary(db, site, rng)


@router.get("/sites/{site_id}/frustration")
def frustration(site: Website = Depends(get_owned_website), rng: DateRange = Depends(date_range),
                db: Session = Depends(get_db)):
    return behaviour.frustration(db, site, rng)


@router.get("/sites/{site_id}/recordings")
def recordings(site: Website = Depends(get_owned_website), rng: DateRange = Depends(date_range),
               db: Session = Depends(get_db)):
    return behaviour.recordings_list(db, site, rng)


@router.get("/sites/{site_id}/recordings/{session_id}")
def recording(session_id: str, site: Website = Depends(get_owned_website), db: Session = Depends(get_db)):
    rec = behaviour.recording_detail(db, site, session_id)
    if rec is None:
        raise HTTPException(404, "Recording not found")
    return rec


# ---------- Funnels ----------
@router.get("/sites/{site_id}/funnels")
def list_funnels(site: Website = Depends(get_owned_website), rng: DateRange = Depends(date_range),
                 db: Session = Depends(get_db)):
    funnels = db.scalars(select(Funnel).where(Funnel.website_id == site.id).order_by(Funnel.id)).all()
    return [{"id": f.id, "name": f.name, "steps": behaviour.funnel(db, site, rng, f.steps)} for f in funnels]


@router.post("/sites/{site_id}/funnels", status_code=201)
def create_funnel(body: FunnelIn, site: Website = Depends(get_owned_website), db: Session = Depends(get_db)):
    f = Funnel(website_id=site.id, name=body.name, steps=[s.model_dump() for s in body.steps])
    db.add(f)
    db.commit()
    return {"id": f.id, "name": f.name}


@router.delete("/sites/{site_id}/funnels/{funnel_id}", status_code=204)
def delete_funnel(funnel_id: int, site: Website = Depends(get_owned_website), db: Session = Depends(get_db)):
    f = db.get(Funnel, funnel_id)
    if f is None or f.website_id != site.id:
        raise HTTPException(404, "Funnel not found")
    db.delete(f)
    db.commit()


# ---------- AI ----------
@router.get("/sites/{site_id}/insights")
def insights(site: Website = Depends(get_owned_website), rng: DateRange = Depends(date_range),
             db: Session = Depends(get_db)):
    return ai.site_insights(db, site, rng)


@router.post("/sites/{site_id}/ask")
def ask(body: AskIn, site: Website = Depends(get_owned_website), rng: DateRange = Depends(date_range),
        db: Session = Depends(get_db)):
    return ai.ask(db, site, rng, body.question)


# ---------- Portfolio: all my websites side by side ----------
@router.get("/portfolio")
def portfolio(user: User = Depends(get_current_user), rng: DateRange = Depends(date_range),
              db: Session = Depends(get_db)):
    sites = db.scalars(select(Website).where(Website.user_id == user.id).order_by(Website.id)).all()
    out = []
    for s in sites:
        ov = metrics.overview(db, s, rng)
        fr = behaviour.frustration(db, s, rng)["pages"]
        out.append({
            "id": s.id, "name": s.name, "domain": s.domain, "kpis": ov["kpis"], "changes": ov["changes"],
            "spark": [p["pageviews"] for p in ov["series"]],
            "top_source": ov["top_sources"][0]["source"] if ov["top_sources"] else None,
            "worst_page": fr[0]["path"] if fr else None,
        })
    return out

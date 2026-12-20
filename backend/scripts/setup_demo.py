"""
setup_demo.py - one command to prepare the demo.

    python -m scripts.setup_demo --email you@example.com --password "YourPass123" --name "Swetha"

What it does:
  1. Creates your zLens login (or reuses it if it exists).
  2. Adds the three demo websites (zVerse, zForge, zOps) with unique tracking IDs.
  3. Writes each tracking ID into demo-sites/<site>/zlens-config.js, so the sites start sending data.
  4. Creates a funnel for each site.
  5. OPTIONAL --simulate-days 30: adds 30 days of SIMULATED visit history, so trends, anomaly
     detection and AI insights have enough data to show. Every simulated visit is flagged
     (sessions.simulated = true) and the dashboard shows how much of the data is simulated.
     Clicks and replays are never simulated: heatmaps and recordings only show real visits.

Run with --host https://your-backend.onrender.com when preparing the live version.
"""
import argparse
import random
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import insert, select

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.auth import hash_password, verify_password  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.models import Event, Funnel, User, VisitSession, Website  # noqa: E402
from app.routers.websites import new_tracking_id  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]  # the zlens folder

SITES = {
    "zverse": {
        "name": "zVerse",
        "pages": {"/": "zVerse - AI-powered learning", "/courses": "Courses - zVerse",
                  "/course": "Course details - zVerse", "/enroll": "Enroll - zVerse",
                  "/login": "Sign in - zVerse"},
        "funnel": ("Enrollment", [("page", "/", "Home"), ("page", "/courses", "Courses"),
                                  ("page", "/course", "Course page"), ("event", "enroll", "Enrollment submitted")]),
        "entries": {"/": 0.55, "/courses": 0.25, "/course": 0.15, "/login": 0.05},
        "next": {"/": ["/courses", "/login"], "/courses": ["/course"],
                 "/course": ["/enroll", "/courses"], "/enroll": [], "/login": ["/"]},
        "form_page": "/enroll", "form": "enroll", "cta_page": "/course", "cta": "enroll_click",
        "daily": 42, "growth": 0.012, "anomaly": ("spike", 6, 2.6),
    },
    "zforge": {
        "name": "zForge",
        "pages": {"/": "zForge - Mentor-led training academy", "/programs": "Programs - zForge",
                  "/mentors": "Mentors - zForge", "/apply": "Apply - zForge"},
        "funnel": ("Application", [("page", "/", "Home"), ("page", "/programs", "Programs"),
                                   ("page", "/apply", "Apply page"), ("event", "apply", "Application submitted")]),
        "entries": {"/": 0.6, "/programs": 0.3, "/mentors": 0.1},
        "next": {"/": ["/programs", "/mentors"], "/programs": ["/apply", "/mentors"],
                 "/mentors": ["/programs", "/apply"], "/apply": []},
        "form_page": "/apply", "form": "apply", "cta_page": "/programs", "cta": "program_view_syllabus",
        "daily": 30, "growth": 0.004, "anomaly": ("drop", 4, 0.3),
    },
    "zops": {
        "name": "zOps",
        "pages": {"/": "Dashboard - zOps", "/students": "Students - zOps",
                  "/mentors": "Submissions - zOps", "/payments": "Payments - zOps",
                  "/certificates": "Certificates - zOps", "/directory": "Directory - zOps"},
        "funnel": ("Certificate pipeline", [("page", "/mentors", "Mentor submissions"),
                                            ("event", "mentor-submission", "Record submitted"),
                                            ("page", "/certificates", "Certificates"),
                                            ("event", "certificate_issued", "Certificate issued")]),
        "entries": {"/": 0.6, "/students": 0.2, "/mentors": 0.12, "/certificates": 0.08},
        "next": {"/": ["/students", "/mentors", "/payments", "/certificates"],
                 "/students": ["/payments", "/certificates", "/"], "/mentors": ["/students", "/certificates"],
                 "/payments": ["/certificates", "/students"], "/certificates": ["/payments", "/directory"],
                 "/directory": ["/students", "/"]},
        "form_page": "/mentors", "form": "mentor-submission", "cta_page": "/certificates",
        "cta": "certificate_issued", "daily": 14, "growth": 0.0, "anomaly": None,
    },
}

SOURCES = [(("direct", ""), 0.32), (("search", "google.com"), 0.30), (("social", "instagram.com"), 0.12),
           (("social", "linkedin.com"), 0.08), (("social", "youtube.com"), 0.05),
           (("referral", "naukri.com"), 0.05), (("campaign", ""), 0.08)]
COUNTRIES = [("IN", 0.82), ("AE", 0.05), ("US", 0.05), ("SG", 0.03), ("GB", 0.03), ("MY", 0.02)]
BROWSERS = {"mobile": [(("Chrome", "Android"), 0.7), (("Safari", "iOS"), 0.3)],
            "desktop": [(("Chrome", "Windows"), 0.62), (("Edge", "Windows"), 0.18), (("Safari", "macOS"), 0.12),
                        (("Firefox", "Windows"), 0.08)],
            "tablet": [(("Safari", "iOS"), 0.6), (("Chrome", "Android"), 0.4)]}

EVENT_DEFAULTS = dict(path="", url="", title="", x=None, y=None, page_w=None, page_h=None, scroll_pct=None,
                      duration_ms=None, element="", text="", name="", props={"simulated": True})


def pick(options):
    """options = [(value, weight), ...] -> one value, chosen by weight."""
    values, weights = zip(*options)
    return random.choices(values, weights=weights)[0]


def write_config(key: str, tracking_id: str, host: str) -> None:
    path = ROOT / "demo-sites" / key / "zlens-config.js"
    path.write_text(
        "// Generated by backend/scripts/setup_demo.py - the zLens snippet for this site.\n"
        f'window.ZLENS_HOST = "{host}";\n'
        f'window.ZLENS_SITE_ID = "{tracking_id}";\n'
        "(function () {\n"
        '  var s = document.createElement("script");\n'
        "  s.async = true;\n"
        '  s.src = window.ZLENS_HOST + "/zlens.js";\n'
        '  s.setAttribute("data-site", window.ZLENS_SITE_ID);\n'
        "  document.head.appendChild(s);\n"
        "})();\n",
        encoding="utf-8",
    )


def simulate(db, site: Website, cfg: dict, days: int) -> int:
    """Generate realistic but clearly flagged visit history for one site."""
    ist = timedelta(hours=5, minutes=30)
    today_local = (datetime.now(timezone.utc) + ist).date()
    visitors = [uuid.uuid4().hex for _ in range(cfg["daily"] * days // 2)]
    sessions, events = [], []

    for d in range(days, 0, -1):
        day = today_local - timedelta(days=d)
        weekday_factor = 0.72 if day.weekday() >= 5 else 1.0
        n = cfg["daily"] * weekday_factor * (1 + cfg["growth"] * (days - d)) * random.uniform(0.85, 1.15)
        if cfg["anomaly"] and d == cfg["anomaly"][1]:
            n *= cfg["anomaly"][2]
        for _ in range(max(1, int(n))):
            device = pick([("mobile", 0.56), ("desktop", 0.38), ("tablet", 0.06)])
            browser, os_name = pick(BROWSERS[device])
            source, ref = pick(SOURCES)
            utm = {"utm_source": "", "utm_medium": "", "utm_campaign": ""}
            if source == "campaign":
                utm = random.choice([
                    {"utm_source": "instagram", "utm_medium": "paid_social", "utm_campaign": "dec_ai_bootcamp"},
                    {"utm_source": "newsletter", "utm_medium": "email", "utm_campaign": "december_digest"},
                    {"utm_source": "whatsapp", "utm_medium": "community", "utm_campaign": "alumni_referral"}])
            local_start = datetime.combine(day, datetime.min.time()) + timedelta(
                hours=random.choices(range(24), weights=[1, 1, 1, 1, 1, 2, 3, 5, 7, 9, 10, 10, 9, 8, 8, 9,
                                                         9, 8, 8, 9, 10, 8, 5, 2])[0],
                minutes=random.randint(0, 59), seconds=random.randint(0, 59))
            t = local_start - ist
            sid, vid = uuid.uuid4().hex, random.choice(visitors)

            entry = pick([(p, w) for p, w in cfg["entries"].items()])
            path, journey = entry, [entry]
            stay = 0.62 if device == "desktop" else 0.45
            while cfg["next"][path] and random.random() < stay and len(journey) < 7:
                path = random.choice(cfg["next"][path])
                journey.append(path)

            for i, p in enumerate(journey):
                events.append(dict(website_id=site.id, session_id=sid, visitor_id=vid, type="pageview", ts=t,
                                   path=p, url="", title=cfg["pages"][p], props={"simulated": True}))
                dwell = min(random.lognormvariate(3.6, 0.8), 1500)
                depth = int(min(100, max(10, random.gauss(70 if device == "desktop" else 55, 22))))
                if p == cfg["cta_page"] and random.random() < 0.35:
                    events.append(dict(website_id=site.id, session_id=sid, visitor_id=vid, type="custom",
                                       ts=t + timedelta(seconds=dwell * 0.6), path=p, name=cfg["cta"],
                                       props={"simulated": True}))
                if p == cfg["form_page"]:
                    events.append(dict(website_id=site.id, session_id=sid, visitor_id=vid, type="form_start",
                                       ts=t + timedelta(seconds=5), path=p, name=cfg["form"], props={"simulated": True}))
                    ok = random.random() < (0.62 if device == "desktop" else 0.34)
                    events.append(dict(website_id=site.id, session_id=sid, visitor_id=vid,
                                       type="form_submit" if ok else "form_abandon",
                                       ts=t + timedelta(seconds=dwell * 0.9), path=p, name=cfg["form"],
                                       props={"simulated": True}))
                    if device == "mobile" and random.random() < 0.18:
                        events.append(dict(website_id=site.id, session_id=sid, visitor_id=vid, type="rage_click",
                                           ts=t + timedelta(seconds=dwell * 0.7), path=p, element="button#submit",
                                           text="Submit", props={"simulated": True}))
                if p == cfg["cta_page"] and random.random() < 0.08:
                    events.append(dict(website_id=site.id, session_id=sid, visitor_id=vid, type="dead_click",
                                       ts=t + timedelta(seconds=dwell * 0.4), path=p, element="img.hero",
                                       props={"simulated": True}))
                events.append(dict(website_id=site.id, session_id=sid, visitor_id=vid, type="scroll",
                                   ts=t + timedelta(seconds=dwell), path=p, scroll_pct=depth, props={"simulated": True}))
                events.append(dict(website_id=site.id, session_id=sid, visitor_id=vid, type="page_leave",
                                   ts=t + timedelta(seconds=dwell), path=p, duration_ms=int(dwell * 1000),
                                   props={"simulated": True}))
                t += timedelta(seconds=dwell + random.uniform(1, 4))

            sessions.append(dict(
                id=sid, website_id=site.id, visitor_id=vid, started_at=local_start - ist, last_seen_at=t,
                pageviews=len(journey), event_count=len(journey) * 3, entry_path=journey[0], exit_path=journey[-1],
                source=source, referrer_domain=ref, device=device, browser=browser, os=os_name,
                country=pick(COUNTRIES), screen_w=390 if device == "mobile" else 1440, has_recording=False,
                simulated=True, **utm))

    for i in range(0, len(sessions), 1000):
        db.execute(insert(VisitSession), sessions[i:i + 1000])
    events = [{**EVENT_DEFAULTS, **e} for e in events]   # every row needs the same columns
    for i in range(0, len(events), 2000):
        db.execute(insert(Event), events[i:i + 2000])
    db.commit()
    return len(sessions)


def main():
    ap = argparse.ArgumentParser(description="Prepare the zLens demo")
    ap.add_argument("--email", required=True)
    ap.add_argument("--password", required=True)
    ap.add_argument("--name", default="zLens Admin")
    ap.add_argument("--host", default="http://localhost:8000", help="Backend URL the demo sites send events to")
    ap.add_argument("--simulate-days", type=int, default=0, help="Add N days of flagged simulated history")
    args = ap.parse_args()

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    email = args.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(email=email, name=args.name, password_hash=hash_password(args.password))
        db.add(user)
        db.commit()
        print(f"Created login {email}")
    elif not verify_password(args.password, user.password_hash):
        sys.exit("That email exists with a different password.")
    else:
        print(f"Using existing login {email}")

    for key, cfg in SITES.items():
        site = db.scalar(select(Website).where(Website.user_id == user.id, Website.name == cfg["name"]))
        if site is None:
            site = Website(user_id=user.id, name=cfg["name"], domain="", tracking_id=new_tracking_id(db))
            db.add(site)
            db.commit()
            fname, steps = cfg["funnel"]
            db.add(Funnel(website_id=site.id, name=fname,
                          steps=[{"type": t, "value": v, "label": lbl} for t, v, lbl in steps]))
            db.commit()
        write_config(key, site.tracking_id, args.host.rstrip("/"))
        print(f"  {cfg['name']:8} tracking ID {site.tracking_id}  -> demo-sites/{key}/zlens-config.js")
        if args.simulate_days > 0:
            already = db.scalar(select(VisitSession.id).where(VisitSession.website_id == site.id,
                                                              VisitSession.simulated.is_(True)).limit(1))
            if already:
                print("           simulated history already exists, skipped")
            else:
                n = simulate(db, site, cfg, args.simulate_days)
                print(f"           added {n} simulated visits over {args.simulate_days} days")
    db.close()
    print("Done. Log in to the dashboard with this email and password.")


if __name__ == "__main__":
    main()

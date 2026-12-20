"""
sync_config.py - make the demo sites use the tracking IDs stored in the database.

Each demo site's zlens-config.js holds a tracking ID. If those IDs came from a different
database (for example a local SQLite test), the live backend rejects their events and the
dashboard shows 0. This script reads the real IDs for an account and writes them into the
three config files. Nothing else in the files changes.

Run from the backend folder:
    python -m scripts.sync_config --email you@example.com
"""
import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.database import SessionLocal  # noqa: E402
from app.models import User, Website  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]  # the zlens folder
SITES = {"zVerse": "zverse", "zForge": "zforge", "zOps": "zops"}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--email", required=True)
    args = ap.parse_args()

    db = SessionLocal()
    user = db.query(User).filter_by(email=args.email.strip().lower()).first()
    if not user:
        user = db.query(User).filter(User.email.ilike(args.email.strip())).first()
    if not user:
        print("No account with that email in this database.")
        return

    for site in db.query(Website).filter_by(user_id=user.id).all():
        folder = SITES.get(site.name)
        if not folder:
            continue
        path = ROOT / "demo-sites" / folder / "zlens-config.js"
        text = path.read_text(encoding="utf-8")
        old = re.search(r'ZLENS_SITE_ID = "([^"]*)"', text)
        new_text = re.sub(r'ZLENS_SITE_ID = "[^"]*"', f'ZLENS_SITE_ID = "{site.tracking_id}"', text)
        path.write_text(new_text, encoding="utf-8")
        before = old.group(1) if old else "?"
        status = "already correct" if before == site.tracking_id else f"changed from {before}"
        print(f"{site.name:7} {site.tracking_id}  ({status})")


if __name__ == "__main__":
    main()

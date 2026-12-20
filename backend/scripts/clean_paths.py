"""
clean_paths.py - one-time tidy-up: renames old page paths in the database to clean names.

    python -m scripts.clean_paths

"/courses.html" -> "/courses", "/index.html" -> "/" in events, sessions and funnel steps.
Safe to run more than once (already-clean paths are left alone).
"""
import sys
from pathlib import Path

from sqlalchemy import select, update

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.database import SessionLocal  # noqa: E402
from app.models import Event, Funnel, VisitSession  # noqa: E402
from app.utils.labels import clean_path  # noqa: E402


def main():
    db = SessionLocal()
    changed = 0
    for column in (Event.path, VisitSession.entry_path, VisitSession.exit_path):
        for (old,) in db.execute(select(column).distinct()).all():
            new = clean_path(old or "/")
            if new != old:
                res = db.execute(update(column.class_).where(column == old).values({column.key: new}))
                changed += res.rowcount
    for f in db.scalars(select(Funnel)).all():
        steps = [dict(s, value=clean_path(s["value"])) if s.get("type") == "page" else s for s in f.steps]
        if steps != f.steps:
            f.steps = steps
            changed += 1
    db.commit()
    db.close()
    print(f"Done: {changed} rows updated to clean page names.")


if __name__ == "__main__":
    main()

"""
config.py - all settings in one place, read from environment variables.

Locally they come from backend/.env (loaded by python-dotenv).
On Render they are set in the service's "Environment" tab.
Secrets never live in the code.
"""
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent  # .../backend
load_dotenv(BASE_DIR / ".env")


def _database_url() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        # No database configured: fall back to a local SQLite file so the app still runs.
        return f"sqlite:///{BASE_DIR / 'zlens_local.db'}"
    # Neon/Render give "postgresql://..." or "postgres://...".
    # SQLAlchemy needs to know which driver to use, so we tell it to use psycopg (v3).
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


DATABASE_URL = _database_url()

# Used to sign login tokens (JWT). Must be long and random in production.
JWT_SECRET = os.getenv("JWT_SECRET", "dev-only-change-me-in-production")
JWT_EXPIRE_HOURS = int(os.getenv("JWT_EXPIRE_HOURS", "72"))

# Optional: Google Gemini key for AI insights. Without it, zLens uses rule-based text.
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash").strip()

# Public URL of this backend (used to build the tracking snippet).
PUBLIC_API_URL = os.getenv("PUBLIC_API_URL", "http://localhost:8000").rstrip("/")

# A session ends after this many minutes without activity (same rule as Google Analytics).
SESSION_TIMEOUT_MINUTES = 30

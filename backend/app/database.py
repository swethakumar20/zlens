"""
database.py - connects SQLAlchemy to PostgreSQL (or SQLite when no DATABASE_URL is set).

- engine: the connection pool to the database
- SessionLocal: creates one database session per request
- get_db: FastAPI dependency that opens a session and always closes it
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import DATABASE_URL

is_sqlite = DATABASE_URL.startswith("sqlite")

engine = create_engine(
    DATABASE_URL,
    # pool_pre_ping checks a connection before using it. Neon closes idle connections,
    # so without this the first request after a quiet period could fail.
    pool_pre_ping=True,
    connect_args={"check_same_thread": False} if is_sqlite else {},
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    """Parent class for every table in models.py."""


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

from __future__ import annotations

from pathlib import Path
from typing import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Base SQLAlchemy 2 declarative class."""


@event.listens_for(Engine, "connect")
def _set_sqlite_pragma(dbapi_connection, connection_record) -> None:
    """Enforce SQLite foreign keys and WAL concurrency mode."""
    module_name = type(dbapi_connection).__module__
    if "sqlite3" in module_name:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.close()


def normalize_database_url(database_url: str) -> str:
    """
    Normalize local SQLite and cloud Neon PostgreSQL URLs for SQLAlchemy 2 + psycopg3.
    - Converts `postgres://` and bare `postgresql://` to `postgresql+psycopg://`
    - Ensures `sslmode=require` on Neon hosts if omitted
    """
    raw = (database_url or "").strip()
    if not raw:
        return "sqlite:///./data/mandli.db"
    if raw.startswith("postgres://"):
        raw = "postgresql+psycopg://" + raw[len("postgres://") :]
    elif raw.startswith("postgresql://"):
        raw = "postgresql+psycopg://" + raw[len("postgresql://") :]

    if raw.startswith("postgresql") and "neon.tech" in raw.lower() and "sslmode=" not in raw.lower():
        sep = "&" if "?" in raw else "?"
        raw = f"{raw}{sep}sslmode=require"
    return raw


def create_app_engine(database_url: str | None = None) -> Engine:
    """Create a configured SQLAlchemy engine for SQLite (local/tests) or Neon PostgreSQL."""
    url = normalize_database_url(database_url or get_settings().database_url)
    connect_args = {}
    if url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
        raw_path = url.replace("sqlite:///", "", 1)
        if raw_path not in (":memory:", "") and not raw_path.startswith(":"):
            db_path = Path(raw_path)
            if db_path.parent:
                db_path.parent.mkdir(parents=True, exist_ok=True)
        return create_engine(url, connect_args=connect_args, future=True)

    return create_engine(
        url,
        connect_args={"prepare_threshold": None},
        pool_pre_ping=True,
        pool_recycle=280,
        pool_size=5,
        max_overflow=10,
        future=True,
    )


engine = create_app_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a transactional database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

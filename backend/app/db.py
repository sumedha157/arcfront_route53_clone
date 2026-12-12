import os

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./route53.db")


class Base(DeclarativeBase):
    pass


def enable_sqlite_fks(engine: Engine) -> None:
    # SQLite ignores ON DELETE CASCADE unless this pragma is set on every connection.
    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_conn, _record):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")


engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
enable_sqlite_fks(engine)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def get_db():
    with SessionLocal() as db:
        yield db


def contains(column, term: str):
    """Case-insensitive substring match; escapes LIKE wildcards so '_' in DNS names matches literally."""
    escaped = term.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return column.ilike(f"%{escaped}%", escape="\\")

from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker

from app.db import Base, enable_sqlite_fks
from app.models import HostedZone, Record
from app.seed import SAMPLE_ZONES, seed_sample_zones


def test_seed_sample_zones_is_valid_and_idempotent():
    engine = create_engine("sqlite://")
    enable_sqlite_fks(engine)
    Base.metadata.create_all(engine)
    with sessionmaker(bind=engine)() as db:
        seed_sample_zones(db)
        seed_sample_zones(db)  # second run must not duplicate
        assert db.scalar(select(func.count(HostedZone.id))) == len(SAMPLE_ZONES)
        user_records = sum(len(recs) for _, _, recs in SAMPLE_ZONES)
        assert db.scalar(select(func.count(Record.id))) == user_records + 2 * len(SAMPLE_ZONES)

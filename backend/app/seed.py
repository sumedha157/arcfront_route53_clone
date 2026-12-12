import os

from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from app.auth import hash_password
from app.models import HostedZone, Record, User
from app.routers.zones import create_zone
from app.validators import normalize_record_name, normalize_values

DEMO_USERNAME = os.getenv("DEMO_USERNAME", "demo")
DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "demo1234")

SAMPLE_ZONES = [
    (
        "example.com",
        "Production website",
        [
            ("", "A", 300, ["192.0.2.10"]),
            ("www", "CNAME", 300, ["example.com"]),
            ("", "MX", 3600, ["10 mail.example.com", "20 mail2.example.com"]),
            ("", "TXT", 300, ["v=spf1 include:_spf.example.com -all"]),
            ("", "CAA", 3600, ['0 issue "amazon.com"']),
            ("api", "AAAA", 300, ["2001:db8::10"]),
            ("_sip._tcp", "SRV", 300, ["10 60 5060 sip.example.com"]),
        ],
    ),
    ("acme-internal.net", "Staging environment", [("app", "A", 60, ["10.0.1.15", "10.0.1.16"])]),
    ("2.0.192.in-addr.arpa", "Reverse lookup", [("10", "PTR", 3600, ["example.com"])]),
]


def seed_demo_user(db: DbSession) -> None:
    if db.scalar(select(User).where(User.username == DEMO_USERNAME)) is None:
        db.add(User(username=DEMO_USERNAME, password_hash=hash_password(DEMO_PASSWORD)))
        db.commit()


def seed_sample_zones(db: DbSession) -> None:
    """Fill an empty database with a few zones so the demo is not blank."""
    if db.scalar(select(func.count(HostedZone.id))):
        return
    for name, comment, records in SAMPLE_ZONES:
        zone = create_zone(db, name + ".", comment=comment)
        for rname, rtype, ttl, values in records:
            db.add(
                Record(
                    zone_id=zone.id,
                    name=normalize_record_name(rname, zone.name),
                    type=rtype,
                    ttl=ttl,
                    values=normalize_values(rtype, values),
                )
            )
    db.commit()

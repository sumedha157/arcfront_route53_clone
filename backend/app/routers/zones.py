import secrets
import string
import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session as DbSession

from app.auth import current_user
from app.db import contains, get_db
from app.errors import ApiError
from app.models import HostedZone, Record
from app.schemas import Page, ZoneCreate, ZoneOut, ZoneUpdate
from app.validators import normalize_domain

router = APIRouter(prefix="/hosted-zones", tags=["hosted-zones"], dependencies=[Depends(current_user)])

_ID_CHARS = string.ascii_uppercase + string.digits


def is_default_record(rec: Record, zone: HostedZone) -> bool:
    """The SOA and apex NS records Route 53 creates with every zone."""
    return rec.type == "SOA" or (rec.type == "NS" and rec.name == zone.name)


def get_zone_or_404(db: DbSession, zone_id: str) -> HostedZone:
    zone = db.get(HostedZone, zone_id)
    if zone is None:
        raise ApiError(404, "NoSuchHostedZone", f"No hosted zone found with ID: {zone_id}")
    return zone


def zone_out(db: DbSession, zone: HostedZone) -> ZoneOut:
    db.refresh(zone)  # reload the derived record_count
    ns = db.scalar(
        select(Record.values).where(Record.zone_id == zone.id, Record.type == "NS", Record.name == zone.name)
    )
    return ZoneOut.model_validate(zone).model_copy(update={"name_servers": ns or []})


def create_zone(
    db: DbSession, name: str, type: str = "public", comment: str = "", vpc_id=None, vpc_region=None
) -> HostedZone:
    """Create a zone plus its default NS and SOA records, as Route 53 does."""
    ns = [f"ns-{secrets.randbelow(2048)}.awsdns-{secrets.randbelow(64):02d}.{tld}." for tld in ("com", "net", "org", "co.uk")]
    zone = HostedZone(
        id="Z" + "".join(secrets.choice(_ID_CHARS) for _ in range(20)),
        name=name,
        type=type,
        comment=comment,
        caller_reference=str(uuid.uuid4()),
        vpc_id=vpc_id,
        vpc_region=vpc_region,
        records=[
            Record(name=name, type="NS", ttl=172800, values=ns),
            Record(name=name, type="SOA", ttl=900, values=[f"{ns[0]} awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400"]),
        ],
    )
    db.add(zone)
    db.commit()
    return zone


@router.get("", response_model=Page[ZoneOut])
def list_zones(
    search: str = "",
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    db: DbSession = Depends(get_db),
):
    q = select(HostedZone)
    if search.strip():
        q = q.where(or_(contains(HostedZone.name, search), contains(HostedZone.comment, search), contains(HostedZone.id, search)))
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.order_by(HostedZone.name, HostedZone.id).offset((page - 1) * page_size).limit(page_size))
    return Page(items=[ZoneOut.model_validate(z) for z in rows], total=total, page=page, page_size=page_size)


@router.post("", response_model=ZoneOut, status_code=201)
def create(body: ZoneCreate, db: DbSession = Depends(get_db)):
    try:
        name = normalize_domain(body.name)
    except ValueError as e:
        raise ApiError(400, "InvalidDomainName", str(e)) from None
    private = body.type == "private"
    if private and not (body.vpc_id and body.vpc_region):
        raise ApiError(400, "InvalidInput", "A private hosted zone must be associated with a VPC.")
    vpc = (body.vpc_id, body.vpc_region) if private else (None, None)
    return zone_out(db, create_zone(db, name, body.type, body.comment.strip(), *vpc))


@router.get("/{zone_id}", response_model=ZoneOut)
def get(zone_id: str, db: DbSession = Depends(get_db)):
    return zone_out(db, get_zone_or_404(db, zone_id))


@router.patch("/{zone_id}", response_model=ZoneOut)
def update(zone_id: str, body: ZoneUpdate, db: DbSession = Depends(get_db)):
    zone = get_zone_or_404(db, zone_id)
    zone.comment = body.comment.strip()
    db.commit()
    return zone_out(db, zone)


@router.delete("/{zone_id}", status_code=204)
def delete(zone_id: str, db: DbSession = Depends(get_db)):
    zone = get_zone_or_404(db, zone_id)
    if any(not is_default_record(r, zone) for r in zone.records):
        raise ApiError(
            400,
            "HostedZoneNotEmpty",
            "The specified hosted zone contains non-required resource record sets and so cannot be deleted. "
            "Delete all records except the NS and SOA records first.",
        )
    db.delete(zone)
    db.commit()

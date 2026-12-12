from fastapi import APIRouter, Depends, Query
from sqlalchemy import String, cast, func, or_, select
from sqlalchemy.orm import Session as DbSession

from app.auth import current_user
from app.db import contains, get_db
from app.errors import ApiError
from app.models import HostedZone, Record
from app.routers.zones import get_zone_or_404, is_default_record
from app.schemas import Page, RecordCreate, RecordOut, RecordUpdate
from app.validators import normalize_record_name, normalize_values

router = APIRouter(prefix="/hosted-zones/{zone_id}/records", tags=["records"], dependencies=[Depends(current_user)])


def get_record_or_404(db: DbSession, zone: HostedZone, record_id: int) -> Record:
    rec = db.get(Record, record_id)
    if rec is None or rec.zone_id != zone.id:
        raise ApiError(404, "NoSuchRecord", f"No record found with ID {record_id} in hosted zone {zone.id}")
    return rec


def record_order(zone: HostedZone):
    """Apex records first, then by name and type, as in the Route 53 console."""
    return (Record.name != zone.name, Record.name, Record.type)


def check_new_record(zone: HostedZone, name: str, rtype: str, existing_types: list[str]) -> None:
    """Reject a new record set that duplicates or conflicts with the types already at `name`."""
    if rtype in existing_types:
        raise ApiError(409, "RecordAlreadyExists", f"A record named {name} with type {rtype} already exists.")
    if rtype == "CNAME" and name == zone.name:
        raise ApiError(400, "InvalidInput", f"A CNAME record is not permitted at the zone apex ({zone.name}).")
    if existing_types and (rtype == "CNAME" or "CNAME" in existing_types):
        raise ApiError(
            400,
            "InvalidInput",
            f"RRSet of type CNAME with DNS name {name} is not permitted because it conflicts with other records with the same DNS name.",
        )


@router.get("", response_model=Page[RecordOut])
def list_records(
    zone_id: str,
    search: str = "",
    type: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=300),
    db: DbSession = Depends(get_db),
):
    zone = get_zone_or_404(db, zone_id)
    q = select(Record).where(Record.zone_id == zone.id)
    if type:
        q = q.where(Record.type == type.upper())
    if search.strip():
        q = q.where(or_(contains(Record.name, search), contains(cast(Record.values, String), search)))
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.order_by(*record_order(zone)).offset((page - 1) * page_size).limit(page_size))
    return Page(items=[RecordOut.model_validate(r) for r in rows], total=total, page=page, page_size=page_size)


@router.post("", response_model=RecordOut, status_code=201)
def create(zone_id: str, body: RecordCreate, db: DbSession = Depends(get_db)):
    zone = get_zone_or_404(db, zone_id)
    rtype = body.type.upper()
    if rtype == "SOA":
        raise ApiError(400, "InvalidInput", "The SOA record is created with the hosted zone and cannot be added.")
    try:
        name = normalize_record_name(body.name, zone.name)
        values = normalize_values(rtype, body.values)
    except ValueError as e:
        raise ApiError(400, "InvalidInput", str(e)) from None

    existing = db.scalars(select(Record.type).where(Record.zone_id == zone.id, Record.name == name)).all()
    check_new_record(zone, name, rtype, list(existing))

    rec = Record(zone_id=zone.id, name=name, type=rtype, ttl=body.ttl, values=values)
    db.add(rec)
    db.commit()
    return rec


@router.get("/{record_id}", response_model=RecordOut)
def get(zone_id: str, record_id: int, db: DbSession = Depends(get_db)):
    return get_record_or_404(db, get_zone_or_404(db, zone_id), record_id)


@router.patch("/{record_id}", response_model=RecordOut)
def update(zone_id: str, record_id: int, body: RecordUpdate, db: DbSession = Depends(get_db)):
    rec = get_record_or_404(db, get_zone_or_404(db, zone_id), record_id)
    if body.values is not None:
        try:
            rec.values = normalize_values(rec.type, body.values)
        except ValueError as e:
            raise ApiError(400, "InvalidInput", str(e)) from None
    if body.ttl is not None:
        rec.ttl = body.ttl
    db.commit()
    return rec


@router.delete("/{record_id}", status_code=204)
def delete(zone_id: str, record_id: int, db: DbSession = Depends(get_db)):
    zone = get_zone_or_404(db, zone_id)
    rec = get_record_or_404(db, zone, record_id)
    if is_default_record(rec, zone):
        raise ApiError(400, "CannotDeleteDefaultRecord", "The NS and SOA records at the zone apex cannot be deleted.")
    db.delete(rec)
    db.commit()

from collections import defaultdict
from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse, PlainTextResponse
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.auth import current_user
from app.bind import export_bind, parse_zone_file
from app.db import get_db
from app.errors import ApiError
from app.models import Record
from app.routers.records import check_new_record, record_order
from app.routers.zones import get_zone_or_404, zone_out
from app.schemas import RecordOut, ZoneFileImport

router = APIRouter(prefix="/hosted-zones/{zone_id}", tags=["zone files"], dependencies=[Depends(current_user)])


def _attachment(filename: str) -> dict[str, str]:
    return {"Content-Disposition": f'attachment; filename="{filename}"'}


@router.post("/import", status_code=201)
def import_zone_file(zone_id: str, body: ZoneFileImport, db: DbSession = Depends(get_db)):
    """All or nothing: every record is checked before any is saved."""
    zone = get_zone_or_404(db, zone_id)
    try:
        parsed = parse_zone_file(body.zone_file, zone.name)
    except ValueError as e:
        raise ApiError(400, "InvalidZoneFile", str(e)) from None
    if not parsed:
        raise ApiError(
            400, "InvalidZoneFile", "The zone file has no records to import. SOA and apex NS records are skipped."
        )

    types_by_name: dict[str, list[str]] = defaultdict(list)
    for name, rtype in db.execute(select(Record.name, Record.type).where(Record.zone_id == zone.id)):
        types_by_name[name].append(rtype)
    for rec in parsed:
        check_new_record(zone, rec["name"], rec["type"], types_by_name[rec["name"]])
        types_by_name[rec["name"]].append(rec["type"])

    db.add_all(Record(zone_id=zone.id, **rec) for rec in parsed)
    db.commit()
    return {"created": len(parsed)}


@router.get("/export")
def export_zone(
    zone_id: str,
    fmt: Literal["bind", "json"] = Query("bind", alias="format"),
    db: DbSession = Depends(get_db),
):
    zone = get_zone_or_404(db, zone_id)
    rows = db.scalars(select(Record).where(Record.zone_id == zone.id).order_by(*record_order(zone)))
    records = [RecordOut.model_validate(r).model_dump(mode="json") for r in rows]
    stem = zone.name.removesuffix(".")
    if fmt == "json":
        body = {"zone": zone_out(db, zone).model_dump(mode="json"), "records": records}
        return JSONResponse(body, headers=_attachment(f"{stem}.json"))
    return PlainTextResponse(export_bind(zone.name, records), headers=_attachment(f"{stem}.zone"))

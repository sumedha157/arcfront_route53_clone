from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_serializer


class Timestamped(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    created_at: datetime
    updated_at: datetime

    @field_serializer("created_at", "updated_at")
    def _utc(self, v: datetime) -> str:
        # SQLite returns naive datetimes; they are stored as UTC.
        return (v if v.tzinfo else v.replace(tzinfo=UTC)).isoformat()


class Credentials(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)


class UserOut(BaseModel):
    username: str


class ZoneCreate(BaseModel):
    name: str = Field(max_length=255)
    type: Literal["public", "private"] = "public"
    comment: str = Field("", max_length=256)
    vpc_id: str | None = Field(None, max_length=64)
    vpc_region: str | None = Field(None, max_length=32)


class ZoneUpdate(BaseModel):
    comment: str = Field(max_length=256)


class ZoneOut(Timestamped):
    id: str
    name: str
    type: str
    comment: str
    record_count: int
    caller_reference: str
    vpc_id: str | None
    vpc_region: str | None
    name_servers: list[str] | None = None


class RecordCreate(BaseModel):
    name: str = Field("", max_length=255)
    type: str
    ttl: int = Field(300, ge=0, le=2147483647)
    values: list[str] = Field(max_length=100)


class RecordUpdate(BaseModel):
    ttl: int | None = Field(None, ge=0, le=2147483647)
    values: list[str] | None = Field(None, max_length=100)


class RecordOut(Timestamped):
    id: int
    zone_id: str
    name: str
    type: str
    ttl: int
    values: list[str]
    routing_policy: str


class ZoneFileImport(BaseModel):
    zone_file: str = Field(max_length=1_000_000)


class Page[T](BaseModel):
    items: list[T]
    total: int
    page: int
    page_size: int

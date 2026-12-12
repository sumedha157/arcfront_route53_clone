import os
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app import auth
from app.db import Base, SessionLocal, engine
from app.errors import install_error_handlers
from app.routers import records, zonefile, zones
from app.seed import seed_demo_user, seed_sample_zones


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed_demo_user(db)
        if os.getenv("SEED_SAMPLE_DATA", "true").lower() == "true":
            seed_sample_zones(db)
    yield


app = FastAPI(title="Route 53 Clone API", version="0.1.0", lifespan=lifespan)
install_error_handlers(app)
for r in (auth.router, zones.router, records.router, zonefile.router):
    app.include_router(r, prefix="/api")


@app.get("/api/health", tags=["health"])
def health():
    return {"status": "ok"}

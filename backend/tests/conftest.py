import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db, enable_sqlite_fks
from app.main import app
from app.seed import seed_demo_user

DEMO = {"username": "demo", "password": "demo1234"}


@pytest.fixture
def client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    enable_sqlite_fks(engine)
    Base.metadata.create_all(engine)
    TestSession = sessionmaker(bind=engine, expire_on_commit=False)
    with TestSession() as db:
        seed_demo_user(db)

    def override():
        with TestSession() as db:
            yield db

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture
def auth_client(client):
    r = client.post("/api/auth/login", json=DEMO)
    assert r.status_code == 200
    return client


@pytest.fixture
def zone(auth_client):
    r = auth_client.post("/api/hosted-zones", json={"name": "example.com", "comment": "test zone"})
    assert r.status_code == 201, r.text
    return r.json()

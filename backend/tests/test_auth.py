from tests.conftest import DEMO


def test_login_sets_session_cookie_and_me_returns_user(client):
    r = client.post("/api/auth/login", json=DEMO)
    assert r.status_code == 200
    assert r.json()["username"] == "demo"
    assert "session" in r.cookies

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["username"] == "demo"


def test_login_wrong_password_is_401(client):
    r = client.post("/api/auth/login", json={"username": "demo", "password": "nope"})
    assert r.status_code == 401
    assert r.json()["code"] == "InvalidCredentials"


def test_login_unknown_user_is_401(client):
    r = client.post("/api/auth/login", json={"username": "ghost", "password": "x"})
    assert r.status_code == 401


def test_me_without_session_is_401(client):
    assert client.get("/api/auth/me").status_code == 401


def test_logout_invalidates_session(auth_client):
    token = auth_client.cookies.get("session")
    assert auth_client.post("/api/auth/logout").status_code == 204
    # Replaying the old token must fail: the session row is gone, not only the cookie.
    auth_client.cookies.set("session", token)
    assert auth_client.get("/api/auth/me").status_code == 401


def test_bogus_session_token_is_401(client):
    client.cookies.set("session", "forged")
    assert client.get("/api/auth/me").status_code == 401


def test_protected_endpoints_require_auth(client):
    assert client.get("/api/hosted-zones").status_code == 401
    assert client.post("/api/hosted-zones", json={"name": "x.com"}).status_code == 401

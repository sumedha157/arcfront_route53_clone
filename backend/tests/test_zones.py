import re


def test_create_public_zone_normalizes_and_adds_default_records(auth_client):
    r = auth_client.post("/api/hosted-zones", json={"name": "Example.COM", "comment": "hi"})
    assert r.status_code == 201
    z = r.json()
    assert re.fullmatch(r"Z[0-9A-Z]{20}", z["id"])
    assert z["name"] == "example.com."
    assert z["type"] == "public"
    assert z["comment"] == "hi"
    assert z["record_count"] == 2
    assert len(z["name_servers"]) == 4

    recs = auth_client.get(f"/api/hosted-zones/{z['id']}/records").json()["items"]
    assert sorted(r["type"] for r in recs) == ["NS", "SOA"]
    ns = next(r for r in recs if r["type"] == "NS")
    assert ns["name"] == "example.com."
    assert ns["values"] == z["name_servers"]


def test_create_zone_invalid_name_is_400(auth_client):
    r = auth_client.post("/api/hosted-zones", json={"name": "bad name"})
    assert r.status_code == 400
    assert r.json()["code"] == "InvalidDomainName"


def test_create_private_zone_requires_vpc(auth_client):
    r = auth_client.post("/api/hosted-zones", json={"name": "corp.internal", "type": "private"})
    assert r.status_code == 400
    r = auth_client.post(
        "/api/hosted-zones",
        json={"name": "corp.internal", "type": "private", "vpc_id": "vpc-123", "vpc_region": "us-east-1"},
    )
    assert r.status_code == 201
    assert r.json()["vpc_id"] == "vpc-123"


def test_list_zones_search_and_pagination(auth_client):
    for i in range(12):
        auth_client.post("/api/hosted-zones", json={"name": f"site{i:02d}.com"})
    auth_client.post("/api/hosted-zones", json={"name": "other.org", "comment": "marketing"})

    page1 = auth_client.get("/api/hosted-zones?page=1&page_size=10").json()
    assert page1["total"] == 13
    assert len(page1["items"]) == 10
    assert page1["items"][0]["name"] == "other.org."  # sorted by name

    page2 = auth_client.get("/api/hosted-zones?page=2&page_size=10").json()
    assert len(page2["items"]) == 3

    by_name = auth_client.get("/api/hosted-zones?search=SITE0").json()
    assert by_name["total"] == 10
    by_comment = auth_client.get("/api/hosted-zones?search=market").json()
    assert [z["name"] for z in by_comment["items"]] == ["other.org."]


def test_list_zones_rejects_bad_page_size(auth_client):
    assert auth_client.get("/api/hosted-zones?page_size=0").status_code == 400
    assert auth_client.get("/api/hosted-zones?page_size=1000").status_code == 400


def test_get_zone_and_404(auth_client, zone):
    assert auth_client.get(f"/api/hosted-zones/{zone['id']}").json()["name"] == "example.com."
    r = auth_client.get("/api/hosted-zones/ZNOPE")
    assert r.status_code == 404
    assert r.json()["code"] == "NoSuchHostedZone"


def test_update_zone_comment_only(auth_client, zone):
    r = auth_client.patch(f"/api/hosted-zones/{zone['id']}", json={"comment": "new", "name": "hijack.com"})
    assert r.status_code == 200
    assert r.json()["comment"] == "new"
    assert r.json()["name"] == "example.com."


def test_delete_zone_with_only_default_records(auth_client, zone):
    assert auth_client.delete(f"/api/hosted-zones/{zone['id']}").status_code == 204
    assert auth_client.get(f"/api/hosted-zones/{zone['id']}").status_code == 404


def test_delete_zone_with_user_records_is_blocked(auth_client, zone):
    auth_client.post(
        f"/api/hosted-zones/{zone['id']}/records",
        json={"name": "www", "type": "A", "values": ["192.0.2.1"]},
    )
    r = auth_client.delete(f"/api/hosted-zones/{zone['id']}")
    assert r.status_code == 400
    assert r.json()["code"] == "HostedZoneNotEmpty"

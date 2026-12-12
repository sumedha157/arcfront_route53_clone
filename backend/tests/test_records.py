import pytest


def url(zone, suffix=""):
    return f"/api/hosted-zones/{zone['id']}/records{suffix}"


def create(client, zone, **body):
    body.setdefault("type", "A")
    body.setdefault("values", ["192.0.2.1"])
    return client.post(url(zone), json=body)


def test_create_record_defaults_and_normalizes(auth_client, zone):
    r = create(auth_client, zone, name="WWW", values=["192.0.2.1", "192.0.2.2"])
    assert r.status_code == 201
    rec = r.json()
    assert rec["name"] == "www.example.com."
    assert rec["ttl"] == 300
    assert rec["routing_policy"] == "simple"
    assert rec["values"] == ["192.0.2.1", "192.0.2.2"]
    assert auth_client.get(f"/api/hosted-zones/{zone['id']}").json()["record_count"] == 3


@pytest.mark.parametrize(
    "body",
    [
        {"name": "www", "values": ["999.1.1.1"]},
        {"name": "www.other.org.", "values": ["192.0.2.1"]},
        {"name": "www", "ttl": -1},
        {"name": "", "type": "SOA", "values": ["a. b. 1 2 3 4 5"]},
    ],
)
def test_create_record_validation(auth_client, zone, body):
    r = create(auth_client, zone, **body)
    assert r.status_code == 400, r.text
    assert r.json()["code"] == "InvalidInput"


def test_duplicate_name_and_type_is_409(auth_client, zone):
    create(auth_client, zone, name="www")
    r = create(auth_client, zone, name="www.example.com.")
    assert r.status_code == 409
    assert r.json()["code"] == "RecordAlreadyExists"


def test_cname_rules(auth_client, zone):
    apex = create(auth_client, zone, name="", type="CNAME", values=["x.example.net"])
    assert apex.status_code == 400

    create(auth_client, zone, name="www")
    clash = create(auth_client, zone, name="www", type="CNAME", values=["x.example.net"])
    assert clash.status_code == 400

    ok = create(auth_client, zone, name="blog", type="CNAME", values=["x.example.net"])
    assert ok.status_code == 201
    other_type = create(auth_client, zone, name="blog", type="TXT", values=["hi"])
    assert other_type.status_code == 400


def test_list_records_search_type_filter_and_pagination(auth_client, zone):
    for i in range(5):
        create(auth_client, zone, name=f"web{i}", values=[f"10.0.0.{i}"])
    create(auth_client, zone, name="mail", type="MX", values=["10 mx.example.net"])

    all_ = auth_client.get(url(zone)).json()
    assert all_["total"] == 8
    names = [r["name"] for r in all_["items"]]
    assert names[:2] == ["example.com.", "example.com."]  # apex sorts first

    assert auth_client.get(url(zone, "?type=MX")).json()["total"] == 1
    assert auth_client.get(url(zone, "?search=web")).json()["total"] == 5
    assert auth_client.get(url(zone, "?search=10.0.0.3")).json()["total"] == 1

    page = auth_client.get(url(zone, "?page=2&page_size=3")).json()
    assert len(page["items"]) == 3 and page["page"] == 2


def test_list_records_unknown_zone_is_404(auth_client):
    assert auth_client.get("/api/hosted-zones/ZNOPE/records").status_code == 404


def test_update_record_values_and_ttl(auth_client, zone):
    rec = create(auth_client, zone, name="www").json()
    r = auth_client.patch(url(zone, f"/{rec['id']}"), json={"ttl": 60, "values": ["198.51.100.7"]})
    assert r.status_code == 200
    assert r.json()["ttl"] == 60
    assert r.json()["values"] == ["198.51.100.7"]

    bad = auth_client.patch(url(zone, f"/{rec['id']}"), json={"values": ["nope"]})
    assert bad.status_code == 400


def test_update_record_in_other_zone_is_404(auth_client, zone):
    rec = create(auth_client, zone, name="www").json()
    other = auth_client.post("/api/hosted-zones", json={"name": "other.org"}).json()
    assert auth_client.patch(url(other, f"/{rec['id']}"), json={"ttl": 60}).status_code == 404


def test_delete_record(auth_client, zone):
    rec = create(auth_client, zone, name="www").json()
    assert auth_client.delete(url(zone, f"/{rec['id']}")).status_code == 204
    assert auth_client.get(url(zone, f"/{rec['id']}")).status_code == 404


def test_default_apex_records_cannot_be_deleted_but_can_be_edited(auth_client, zone):
    recs = auth_client.get(url(zone)).json()["items"]
    for rec in recs:
        r = auth_client.delete(url(zone, f"/{rec['id']}"))
        assert r.status_code == 400
        assert r.json()["code"] == "CannotDeleteDefaultRecord"
    ns = next(r for r in recs if r["type"] == "NS")
    assert auth_client.patch(url(zone, f"/{ns['id']}"), json={"ttl": 3600}).status_code == 200


def test_deleting_zone_removes_its_records(auth_client, zone):
    rec = create(auth_client, zone, name="www").json()
    # Remove the user record first (delete guard), then the zone; default records must cascade.
    auth_client.delete(url(zone, f"/{rec['id']}"))
    assert auth_client.delete(f"/api/hosted-zones/{zone['id']}").status_code == 204
    assert auth_client.get(url(zone)).status_code == 404

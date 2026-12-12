def zurl(zone, suffix):
    return f"/api/hosted-zones/{zone['id']}{suffix}"


def record_count(client, zone):
    return client.get(zurl(zone, "")).json()["record_count"]


ZONE_FILE = """\
$ORIGIN example.com.
$TTL 3600
@    IN SOA ns1 hostmaster 1 7200 900 1209600 86400
@    IN NS  ns1.example.net.
www  IN A   192.0.2.80
     IN A   192.0.2.81
mail 300 IN MX 10 mx1
"""


def test_import_creates_record_sets(auth_client, zone):
    r = auth_client.post(zurl(zone, "/import"), json={"zone_file": ZONE_FILE})
    assert r.status_code == 201, r.text
    assert r.json() == {"created": 2}
    recs = auth_client.get(zurl(zone, "/records?search=www")).json()["items"]
    assert recs[0]["values"] == ["192.0.2.80", "192.0.2.81"] and recs[0]["ttl"] == 3600
    assert record_count(auth_client, zone) == 4


def test_import_invalid_line_creates_nothing(auth_client, zone):
    r = auth_client.post(zurl(zone, "/import"), json={"zone_file": "ok A 192.0.2.1\nbad A 999.1.1.1"})
    assert r.status_code == 400
    assert r.json() == {"code": "InvalidZoneFile", "message": "Line 2: '999.1.1.1' is not a valid IPv4 address"}
    assert record_count(auth_client, zone) == 2


def test_import_conflicting_with_existing_record_is_409_and_atomic(auth_client, zone):
    auth_client.post(zurl(zone, "/records"), json={"name": "www", "type": "A", "values": ["192.0.2.1"]})
    r = auth_client.post(zurl(zone, "/import"), json={"zone_file": "new A 192.0.2.2\nwww A 192.0.2.3"})
    assert r.status_code == 409
    assert r.json()["code"] == "RecordAlreadyExists"
    assert record_count(auth_client, zone) == 3


def test_import_cname_conflict_inside_file_is_400(auth_client, zone):
    r = auth_client.post(zurl(zone, "/import"), json={"zone_file": "www A 192.0.2.1\nwww CNAME other.net."})
    assert r.status_code == 400
    assert record_count(auth_client, zone) == 2


def test_import_with_no_records_is_400(auth_client, zone):
    r = auth_client.post(zurl(zone, "/import"), json={"zone_file": "; only SOA\n@ SOA a. b. 1 2 3 4 5\n"})
    assert r.status_code == 400
    assert r.json()["code"] == "InvalidZoneFile"


def test_export_bind(auth_client, zone):
    auth_client.post(zurl(zone, "/records"), json={"name": "www", "type": "A", "values": ["192.0.2.9"]})
    r = auth_client.get(zurl(zone, "/export?format=bind"))
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/plain")
    assert r.headers["content-disposition"] == 'attachment; filename="example.com.zone"'
    assert r.text.startswith("$ORIGIN example.com.\n")
    assert "www.example.com.\t300\tIN\tA\t192.0.2.9" in r.text


def test_export_json(auth_client, zone):
    r = auth_client.get(zurl(zone, "/export?format=json"))
    assert r.status_code == 200
    assert r.headers["content-disposition"] == 'attachment; filename="example.com.json"'
    body = r.json()
    assert body["zone"]["name"] == "example.com."
    assert sorted(rec["type"] for rec in body["records"]) == ["NS", "SOA"]


def test_export_rejects_unknown_format_and_zone(auth_client, zone):
    assert auth_client.get(zurl(zone, "/export?format=csv")).status_code == 400
    assert auth_client.get("/api/hosted-zones/ZNOPE/export").status_code == 404


def test_zone_file_endpoints_require_auth(client):
    assert client.get("/api/hosted-zones/Z1/export").status_code == 401
    assert client.post("/api/hosted-zones/Z1/import", json={"zone_file": "x"}).status_code == 401

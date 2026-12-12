import pytest

from app.bind import export_bind, parse_zone_file

ZONE = "example.com."

SAMPLE = """\
$ORIGIN example.com.
$TTL 1h
; full-line comment
@   IN  SOA ns1 hostmaster (
            2024010101 ; serial
            7200 900 1209600 86400 )
@       IN  NS   ns-1.awsdns-01.com.
@       IN  A    192.0.2.1
www 300 IN  A    192.0.2.10
        IN  A    192.0.2.11          ; owner inherited from previous line
mail        MX   10 mx1
            MX   20 mx2.example.net.
blog        CNAME www
txt         TXT  "v=spf1 include:_spf.example.com ~all ; not a comment"
_sip._tcp   SRV  10 60 5060 sip
@           CAA  0 issue "letsencrypt.org"
sub.example.com. 60 AAAA 2001:db8::1
10          PTR  host
"""


def by_key(records):
    return {(r["name"], r["type"]): r for r in records}


def test_parses_a_realistic_zone_file():
    recs = by_key(parse_zone_file(SAMPLE, ZONE))

    assert recs[("example.com.", "A")] == {"name": "example.com.", "type": "A", "ttl": 3600, "values": ["192.0.2.1"]}
    # Lines with an omitted owner join the previous record set; first TTL wins.
    assert recs[("www.example.com.", "A")]["values"] == ["192.0.2.10", "192.0.2.11"]
    assert recs[("www.example.com.", "A")]["ttl"] == 300
    # Relative names inside RDATA are qualified with $ORIGIN.
    assert recs[("mail.example.com.", "MX")]["values"] == ["10 mx1.example.com.", "20 mx2.example.net."]
    assert recs[("blog.example.com.", "CNAME")]["values"] == ["www.example.com."]
    assert recs[("_sip._tcp.example.com.", "SRV")]["values"] == ["10 60 5060 sip.example.com."]
    assert recs[("10.example.com.", "PTR")]["values"] == ["host.example.com."]
    # Semicolons inside quotes are data, not comments.
    assert recs[("txt.example.com.", "TXT")]["values"] == ['"v=spf1 include:_spf.example.com ~all ; not a comment"']
    assert recs[("example.com.", "CAA")]["values"] == ['0 issue "letsencrypt.org"']
    assert recs[("sub.example.com.", "AAAA")] == {"name": "sub.example.com.", "type": "AAAA", "ttl": 60, "values": ["2001:db8::1"]}


def test_skips_soa_and_apex_ns_but_keeps_delegations():
    text = "$ORIGIN example.com.\n@ NS ns1.x.\ndev NS ns1.dev-dns.net.\n"
    recs = parse_zone_file(text, ZONE)
    assert [(r["name"], r["type"]) for r in recs] == [("dev.example.com.", "NS")]


def test_defaults_origin_to_zone_and_ttl_to_300():
    assert parse_zone_file("www A 192.0.2.5", ZONE) == [
        {"name": "www.example.com.", "type": "A", "ttl": 300, "values": ["192.0.2.5"]}
    ]


@pytest.mark.parametrize(
    "text, message",
    [
        ("www IN A 999.1.1.1", "Line 1: '999.1.1.1' is not a valid IPv4 address"),
        ("ok A 192.0.2.1\nwww IN DS 1 2 3 abc", "Line 2: unsupported record type 'DS'"),
        ("www.other.org. A 192.0.2.1", "Line 1: Record name 'www.other.org.' is not in the hosted zone 'example.com.'"),
        ("www IN A", "Line 1: missing record type or value"),
        ("  IN A 192.0.2.1", "Line 1: no owner name to inherit"),
        ("$INCLUDE other.zone", "Line 1: $INCLUDE is not supported"),
        ("www A ( 192.0.2.1", "Line 1: unbalanced parentheses"),
        ("www CH A 192.0.2.1", "Line 1: unsupported class 'CH'"),
        ("www A ) 192.0.2.1 (", "Line 1: unbalanced parentheses"),
        ("$GENERATE 1-10 host$ A 192.0.2.$", "Line 1: invalid directive '$GENERATE 1-10 host$ A 192.0.2.$'"),
    ],
)
def test_reports_errors_with_line_numbers(text, message):
    with pytest.raises(ValueError) as exc:
        parse_zone_file(text, ZONE)
    assert str(exc.value) == message


@pytest.mark.parametrize(
    "ttl, seconds",
    [("90", 90), ("1h30m", 5400), ("1D12H", 129600), ("1w2d3h4m5s", 788645)],
)
def test_accepts_compound_ttls_in_directive_and_record(ttl, seconds):
    text = f"$TTL {ttl}\na A 192.0.2.1\nb {ttl} A 192.0.2.2"
    assert [r["ttl"] for r in parse_zone_file(text, ZONE)] == [seconds, seconds]


def test_escaped_quotes_inside_txt_are_kept():
    recs = parse_zone_file('t TXT "say \\"hi\\" ; still data"', ZONE)
    assert recs[0]["values"] == ['"say \\"hi\\" ; still data"']


def test_export_round_trips_through_the_parser():
    records = [
        {"name": "example.com.", "type": "NS", "ttl": 172800, "values": ["ns-1.awsdns-01.com."]},
        {"name": "example.com.", "type": "SOA", "ttl": 900, "values": ["ns-1.awsdns-01.com. h.amazon.com. 1 7200 900 1209600 86400"]},
        {"name": "www.example.com.", "type": "A", "ttl": 300, "values": ["192.0.2.10", "192.0.2.11"]},
        {"name": "example.com.", "type": "TXT", "ttl": 60, "values": ['"hello; world"']},
        {"name": "example.com.", "type": "MX", "ttl": 3600, "values": ["10 mail.example.com."]},
    ]
    text = export_bind(ZONE, records)

    assert text.startswith("$ORIGIN example.com.\n")
    assert "www.example.com.\t300\tIN\tA\t192.0.2.11" in text
    user_records = [r for r in records if r["type"] not in ("NS", "SOA")]
    assert by_key(parse_zone_file(text, ZONE)) == by_key(user_records)

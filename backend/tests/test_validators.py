import pytest

from app.validators import normalize_domain, normalize_record_name, normalize_values


class TestNormalizeDomain:
    @pytest.mark.parametrize(
        "raw, expected",
        [
            ("example.com", "example.com."),
            ("Example.COM.", "example.com."),
            ("  sub.example.co.uk ", "sub.example.co.uk."),
            ("xn--bcher-kva.example", "xn--bcher-kva.example."),
        ],
    )
    def test_valid(self, raw, expected):
        assert normalize_domain(raw) == expected

    @pytest.mark.parametrize(
        "raw",
        ["", ".", "exa mple.com", "-bad.com", "bad-.com", "a..com", "a" * 64 + ".com", ("a" * 60 + ".") * 5 + "com"],
    )
    def test_invalid(self, raw):
        with pytest.raises(ValueError):
            normalize_domain(raw)


class TestNormalizeRecordName:
    ZONE = "example.com."

    @pytest.mark.parametrize(
        "raw, expected",
        [
            ("", "example.com."),
            ("@", "example.com."),
            ("www", "www.example.com."),
            ("WWW", "www.example.com."),
            ("a.b", "a.b.example.com."),
            ("www.example.com", "www.example.com."),
            ("www.example.com.", "www.example.com."),
            ("example.com", "example.com."),
            ("*", "*.example.com."),
            ("_sip._tcp", "_sip._tcp.example.com."),
        ],
    )
    def test_valid(self, raw, expected):
        assert normalize_record_name(raw, self.ZONE) == expected

    @pytest.mark.parametrize("raw", ["other.org.", "bad name", "a..b"])
    def test_invalid(self, raw):
        with pytest.raises(ValueError):
            normalize_record_name(raw, self.ZONE)


class TestNormalizeValues:
    @pytest.mark.parametrize(
        "rtype, values, expected",
        [
            ("A", ["192.0.2.1", " 10.0.0.1 "], ["192.0.2.1", "10.0.0.1"]),
            ("AAAA", ["2001:db8::1"], ["2001:db8::1"]),
            ("CNAME", ["Target.Example.net"], ["target.example.net."]),
            ("NS", ["ns1.example.net."], ["ns1.example.net."]),
            ("PTR", ["host.example.com"], ["host.example.com."]),
            ("MX", ["10 mail.example.com"], ["10 mail.example.com."]),
            ("SRV", ["1 10 5269 xmpp.example.com"], ["1 10 5269 xmpp.example.com."]),
            ("TXT", ["hello world"], ['"hello world"']),
            ("TXT", ['"v=spf1 -all"'], ['"v=spf1 -all"']),
            ("CAA", ['0 issue "letsencrypt.org"'], ['0 issue "letsencrypt.org"']),
            ("CAA", ["0 iodef mailto:a@b.com"], ['0 iodef "mailto:a@b.com"']),
            (
                "SOA",
                ["ns-1.awsdns-1.com. hostmaster.example.com. 1 7200 900 1209600 86400"],
                ["ns-1.awsdns-1.com. hostmaster.example.com. 1 7200 900 1209600 86400"],
            ),
        ],
    )
    def test_valid(self, rtype, values, expected):
        assert normalize_values(rtype, values) == expected

    @pytest.mark.parametrize(
        "rtype, values",
        [
            ("A", []),
            ("A", ["   "]),
            ("A", ["256.1.1.1"]),
            ("A", ["2001:db8::1"]),
            ("AAAA", ["192.0.2.1"]),
            ("CNAME", ["a.com", "b.com"]),
            ("CNAME", ["not a host"]),
            ("MX", ["mail.example.com"]),
            ("MX", ["70000 mail.example.com"]),
            ("MX", ["ten mail.example.com"]),
            ("CAA", ["0 issue"]),
            ("SRV", ["1 10 mail.example.com"]),
            ("SRV", ["1 10 99999 x.example.com"]),
            ("CAA", ['0 badtag "x"']),
            ("CAA", ['300 issue "x"']),
            ("TXT", ['"' + "a" * 256 + '"']),
            ("SOA", ["too short"]),
            ("BOGUS", ["x"]),
        ],
    )
    def test_invalid(self, rtype, values):
        with pytest.raises(ValueError):
            normalize_values(rtype, values)

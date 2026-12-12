"""Pure DNS name/value normalizers. Each raises ValueError with a user-facing message."""

import ipaddress
import re

RECORD_TYPES = ("A", "AAAA", "CAA", "CNAME", "MX", "NS", "PTR", "SOA", "SRV", "TXT")
CAA_TAGS = ("issue", "issuewild", "iodef", "issuemail", "issuevmc")

_LABEL = re.compile(r"^(?!-)[a-z0-9_-]{1,63}(?<!-)$")


def normalize_domain(raw: str, allow_wildcard: bool = False) -> str:
    """Lowercase, validate and return the name as an FQDN with one trailing dot."""
    name = raw.strip().lower().removesuffix(".")
    if not name or len(name) > 253:
        raise ValueError(f"'{raw.strip()}' is not a valid domain name")
    for i, label in enumerate(name.split(".")):
        if allow_wildcard and i == 0 and label == "*":
            continue
        if not _LABEL.match(label):
            raise ValueError(f"'{raw.strip()}' is not a valid domain name")
    return name + "."


def normalize_record_name(raw: str, zone_name: str) -> str:
    """Resolve a record name ('', '@', relative or absolute) to an FQDN inside zone_name."""
    raw = raw.strip().lower()
    zone_bare = zone_name.removesuffix(".")
    if raw in ("", "@"):
        return zone_name
    if not raw.endswith(".") and raw != zone_bare and not raw.endswith("." + zone_bare):
        raw = f"{raw}.{zone_bare}"
    fqdn = normalize_domain(raw, allow_wildcard=True)
    if fqdn != zone_name and not fqdn.endswith("." + zone_name):
        raise ValueError(f"Record name '{fqdn}' is not in the hosted zone '{zone_name}'")
    return fqdn


def _int(s: str, lo: int, hi: int, what: str) -> int:
    try:
        n = int(s)
    except ValueError:
        raise ValueError(f"{what} must be a number, got '{s}'") from None
    if not lo <= n <= hi:
        raise ValueError(f"{what} must be between {lo} and {hi}")
    return n


def _fields(v: str, n: int, fmt: str) -> list[str]:
    parts = v.split()
    if len(parts) != n:
        raise ValueError(f"'{v}' must have the format: {fmt}")
    return parts


def _txt(v: str) -> str:
    inner = v[1:-1] if len(v) >= 2 and v[0] == v[-1] == '"' else v
    # shortcut: a long unquoted value is not auto-split into 255-char strings; split it client-side if needed.
    if len(inner) > 255:
        raise ValueError("Each TXT string can be at most 255 characters")
    return f'"{inner}"'


def _caa(v: str) -> str:
    parts = v.split(None, 2)
    if len(parts) != 3:
        raise ValueError(f"'{v}' must have the format: flags tag \"value\"")
    flags, tag, value = parts
    _int(flags, 0, 255, "CAA flags")
    if tag.lower() not in CAA_TAGS:
        raise ValueError(f"CAA tag must be one of: {', '.join(CAA_TAGS)}")
    return f'{flags} {tag.lower()} "{value.strip(chr(34))}"'


def _mx(v: str) -> str:
    prio, host = _fields(v, 2, "priority mail-server")
    return f"{_int(prio, 0, 65535, 'Priority')} {normalize_domain(host)}"


def _srv(v: str) -> str:
    prio, weight, port, target = _fields(v, 4, "priority weight port target")
    nums = (_int(x, 0, 65535, w) for x, w in ((prio, "Priority"), (weight, "Weight"), (port, "Port")))
    return f"{' '.join(map(str, nums))} {normalize_domain(target)}"


def _soa(v: str) -> str:
    mname, rname, *nums = _fields(v, 7, "mname rname serial refresh retry expire minimum")
    ints = [_int(n, 0, 4294967295, "SOA number") for n in nums]
    return " ".join([normalize_domain(mname), normalize_domain(rname), *map(str, ints)])


_NORMALIZERS = {
    "A": lambda v: str(ipaddress.IPv4Address(v)),
    "AAAA": lambda v: str(ipaddress.IPv6Address(v)),
    "CNAME": normalize_domain,
    "NS": normalize_domain,
    "PTR": normalize_domain,
    "MX": _mx,
    "SRV": _srv,
    "TXT": _txt,
    "CAA": _caa,
    "SOA": _soa,
}


def normalize_values(rtype: str, values: list[str]) -> list[str]:
    if rtype not in RECORD_TYPES:
        raise ValueError(f"Unsupported record type '{rtype}'")
    cleaned = [v.strip() for v in values if v.strip()]
    if not cleaned:
        raise ValueError("Enter at least one value")
    if rtype in ("CNAME", "SOA") and len(cleaned) != 1:
        raise ValueError(f"A {rtype} record must have exactly one value")
    out = []
    for v in cleaned:
        try:
            out.append(_NORMALIZERS[rtype](v))
        except ipaddress.AddressValueError:
            raise ValueError(f"'{v}' is not a valid {'IPv4' if rtype == 'A' else 'IPv6'} address") from None
    return out

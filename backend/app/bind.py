"""BIND zone file import and export: the RFC 1035 master-file subset Route 53 accepts."""

import re

from app.validators import RECORD_TYPES, normalize_domain, normalize_record_name, normalize_values

DEFAULT_TTL = 300
CLASSES = {"IN", "CH", "HS", "CS"}
_TOKEN = re.compile(r'"(?:[^"\\]|\\.)*"|\S+')
# Plain seconds (300) or BIND unit form, compound allowed (1h30m, 1w2d).
_TTL = re.compile(r"^(?:\d+|(?:\d+[smhdw])+)$", re.IGNORECASE)
_TTL_PART = re.compile(r"(\d+)([smhdw]?)", re.IGNORECASE)
_TTL_UNITS = {"": 1, "s": 1, "m": 60, "h": 3600, "d": 86400, "w": 604800}
# RDATA positions holding a domain name, which may be relative to $ORIGIN.
_NAME_FIELDS = {"CNAME": [0], "NS": [0], "PTR": [0], "MX": [1], "SRV": [3]}


def _ttl(token: str) -> int | None:
    if not _TTL.match(token):
        return None
    return sum(int(n) * _TTL_UNITS[unit.lower()] for n, unit in _TTL_PART.findall(token))


def _qualify(name: str, origin: str) -> str:
    if name == "@":
        return origin
    return name if name.endswith(".") else f"{name}.{origin}"


def _scan(line: str, depth: int) -> tuple[str, int]:
    """Strip the comment and the parentheses outside quotes; return the text and the new paren depth.

    The depth is negative once a ')' closes more than was opened, even if a later '(' would balance it.
    """
    out, quoted, escaped = [], False, False
    for ch in line:
        if escaped:
            escaped = False
        elif ch == "\\" and quoted:
            escaped = True
        elif ch == '"':
            quoted = not quoted
        elif not quoted and ch == ";":
            break
        elif not quoted and ch in "()":
            depth += 1 if ch == "(" else -1
            if depth < 0:
                break
            ch = " "
        out.append(ch)
    return "".join(out), depth


def _logical_lines(text: str):
    """Yield (first line number, text), joining lines grouped by parentheses."""
    parts, depth, start = [], 0, 0
    for no, raw in enumerate(text.splitlines(), 1):
        line, new_depth = _scan(raw, depth)
        if depth == 0:
            if not line.strip() and new_depth == 0:
                continue
            start, parts = no, []
        parts.append(line)
        depth = new_depth
        if depth < 0:
            raise ValueError(f"Line {no}: unbalanced parentheses")
        if depth == 0:
            yield start, " ".join(parts)
    if depth:
        raise ValueError(f"Line {start}: unbalanced parentheses")


def parse_zone_file(text: str, zone_name: str) -> list[dict]:
    """Parse into record sets ({name, type, ttl, values}), merging lines with the same name and type.

    The SOA and the apex NS records are skipped: Route 53 keeps its own. Raises ValueError("Line N: ...").
    """
    origin, default_ttl, owner = zone_name, DEFAULT_TTL, None
    sets: dict[tuple[str, str], dict] = {}
    for no, line in _logical_lines(text):
        try:
            tokens = _TOKEN.findall(line)
            if tokens[0].startswith("$"):
                directive = tokens[0].upper()
                if directive == "$ORIGIN" and len(tokens) == 2:
                    origin = normalize_domain(_qualify(tokens[1], origin))
                elif directive == "$TTL" and len(tokens) == 2 and _ttl(tokens[1]) is not None:
                    default_ttl = _ttl(tokens[1])
                elif directive == "$INCLUDE":
                    raise ValueError("$INCLUDE is not supported")
                else:
                    raise ValueError(f"invalid directive '{line.strip()}'")
                continue

            if line[0].isspace():
                if owner is None:
                    raise ValueError("no owner name to inherit")
            else:
                owner = normalize_record_name(_qualify(tokens.pop(0), origin), zone_name)

            ttl = None
            while tokens and (tokens[0].upper() in CLASSES or _ttl(tokens[0]) is not None):
                tok = tokens.pop(0)
                if tok.upper() in CLASSES:
                    if tok.upper() != "IN":
                        raise ValueError(f"unsupported class '{tok}'")
                else:
                    ttl = _ttl(tok)
            if len(tokens) < 2:
                raise ValueError("missing record type or value")

            rtype, rdata = tokens[0].upper(), tokens[1:]
            if rtype not in RECORD_TYPES:
                raise ValueError(f"unsupported record type '{tokens[0]}'")
            if rtype == "SOA" or (rtype == "NS" and owner == zone_name):
                continue
            for i in _NAME_FIELDS.get(rtype, []):
                if i < len(rdata):
                    rdata[i] = _qualify(rdata[i], origin)
            [value] = normalize_values(rtype, [" ".join(rdata)])
        except ValueError as e:
            raise ValueError(f"Line {no}: {e}") from None

        record_set = sets.setdefault(
            (owner, rtype),
            {"name": owner, "type": rtype, "ttl": default_ttl if ttl is None else ttl, "values": []},
        )
        record_set["values"].append(value)
    return list(sets.values())


def export_bind(zone_name: str, records: list[dict]) -> str:
    """One line per value, with absolute names so the file needs no $ORIGIN to be read correctly."""
    lines = [f"$ORIGIN {zone_name}", f"$TTL {DEFAULT_TTL}", "; Exported from the Route 53 console clone"]
    for r in records:
        lines += [f"{r['name']}\t{r['ttl']}\tIN\t{r['type']}\t{v}" for v in r["values"]]
    return "\n".join(lines) + "\n"

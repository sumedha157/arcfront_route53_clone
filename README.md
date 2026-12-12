# Route 53 Console Clone

A working clone of the AWS Route 53 console: sign in, manage hosted zones, and manage the DNS records inside them. All data is saved in SQLite behind a FastAPI backend. No real DNS is served; the goal is the Route 53 user experience and workflows.

| Layer    | Stack |
|----------|-------|
| Frontend | Next.js 16 (App Router, TypeScript), [Cloudscape Design System](https://cloudscape.design) |
| Backend  | FastAPI, SQLAlchemy 2, Pydantic 2 |
| Database | SQLite |
| Tests    | pytest (API and validators), Playwright (end-to-end) |

**Demo:** _add the hosted link here after deployment_. Sign in with **demo / demo1234**.

---

## Features

- **Mocked authentication:** sign in, sign out, and a 7-day session kept in an httpOnly cookie. The session survives page reloads. Pages under `/route53/*` redirect to sign-in when there is no session.
- **Hosted zones:** list, search, paginate, choose visible columns, create (public or private with a VPC), edit the description, and delete.
  - Each new zone gets its 4 name servers plus default **NS** and **SOA** records, as in Route 53.
  - A zone can be deleted only when it holds nothing but its NS and SOA records. Otherwise Route 53's "HostedZoneNotEmpty" error is shown.
- **DNS records:** A, AAAA, CNAME, TXT, MX, NS, PTR, SRV and CAA.
  - Records can be listed, searched (by name or value), filtered by type, paginated, created, edited (TTL and values) and bulk-deleted.
  - A record selected in the table opens a details panel with an **Edit record** button.
  - Values are validated per type: IPv4/IPv6 addresses, `priority host` for MX, `priority weight port target` for SRV, `flags tag "value"` for CAA, 255-character TXT strings.
  - DNS rules are enforced: no CNAME at the zone apex, a CNAME cannot share a name with another record, a name+type pair must be unique, and the apex NS/SOA records cannot be deleted.
- **Route 53 look and feel:** the AWS console layout with top navigation, the Route 53 side navigation, breadcrumbs and flash notifications. Tables have filters, pagination and preferences. Deletes use confirmation modals; deleting a zone requires typing `delete`.
- **Placeholders:** Dashboard, Health checks, Profiles, Traffic policies, Resolver, Domains and DNS Firewall each show a "Coming soon" page.
- **Bonus:**
  - **Import zone file:** paste a BIND zone file into a zone.
    - Supported syntax: `$ORIGIN`, `$TTL`, comments, multi-line `( … )` records, owners inherited from the previous line, and relative names.
    - The SOA and apex NS records are skipped, as Route 53 does.
    - Import is all-or-nothing, and errors name the line, for example `Line 2: '999.1.1.1' is not a valid IPv4 address`.
  - **Export zone file:** download a zone as a BIND file or as JSON.
  - **Keyboard shortcuts:** on the zone list and zone details pages, `/` focuses the search box and `c` opens the create form. Shortcuts are ignored while typing.
  - **Dark mode:** in the Settings menu in the top bar, remembered per browser.
  - **Bulk record deletion.**

## Quick start

For a full step-by-step setup, including GitHub and deployment, see [SETUP_GUIDE.md](SETUP_GUIDE.md).

Prerequisites: Python 3.13+ with [uv](https://docs.astral.sh/uv/), and Node 20+ with pnpm.

```bash
# 1. Backend: http://127.0.0.1:8000 (Swagger UI at /docs)
cd backend
uv sync
uv run uvicorn app.main:app --reload

# 2. Frontend: http://localhost:3000 (in a second terminal)
cd frontend
pnpm install
pnpm dev
```

Open http://localhost:3000 and sign in with `demo` / `demo1234`. On first start the backend creates `backend/route53.db` and seeds 3 sample zones.

### Configuration

| Variable | Where | Default | Purpose |
|----------|-------|---------|---------|
| `DATABASE_URL` | backend | `sqlite:///./route53.db` | SQLite file location |
| `DEMO_USERNAME` / `DEMO_PASSWORD` | backend | `demo` / `demo1234` | Seeded sign-in user |
| `SEED_SAMPLE_DATA` | backend | `true` | Seed sample zones into an empty database |
| `COOKIE_SECURE` | backend | `false` | Set to `true` when served over HTTPS |
| `BACKEND_URL` | frontend | `http://127.0.0.1:8000` | Where Next.js forwards `/api/*`. It is read at start-up and at build time. |

## Tests

```bash
cd backend && uv run pytest --cov=app        # 114 tests, 98% coverage
cd frontend && pnpm exec playwright test     # 10 end-to-end journeys; starts both servers on a throwaway DB
cd frontend && pnpm lint && pnpm exec tsc --noEmit
```

The first Playwright run may need `pnpm exec playwright install chromium`.

## Architecture

```
 Browser ──► Next.js (frontend/)                       FastAPI (backend/)              SQLite
            ├─ proxy.ts: no session cookie → /login     ├─ /api/auth/*   (auth.py)
            ├─ Pages: Cloudscape client components ──►  ├─ /api/hosted-zones/*  ──►  route53.db
            └─ rewrites /api/* ─────────────────────►   └─ /api/hosted-zones/{id}/records/*
```

- **Same-origin API.** The browser only talks to Next.js. A Next.js rewrite forwards `/api/*` to FastAPI, so there is no CORS setup and the session cookie stays first-party.
- **Two auth checks.** `src/proxy.ts` redirects requests that have no cookie, before any page renders. FastAPI validates the session on every request, and the client sends the user to `/login` on any 401, so expired or forged cookies are handled.
- **Cloudscape** is AWS's open-source design system, the one the AWS console itself uses. It is why the UI looks and behaves like the real console instead of a generic CRUD app.
- **Server-side search and pagination.** List endpoints take `search`, `page` and `page_size` (plus `type` for records). Tables query the API rather than filtering in the browser.

### Code layout

```
backend/
  app/main.py            FastAPI app, startup (create tables, seed)
  app/auth.py            Login/logout/me, PBKDF2 password hashing, current_user dependency
  app/routers/zones.py   Hosted zone endpoints; default NS/SOA creation; delete guard
  app/routers/records.py Record endpoints; CNAME and uniqueness rules
  app/routers/zonefile.py Zone file import/export endpoints
  app/bind.py            BIND zone file parser and exporter
  app/validators.py      Pure functions: domain names, record names, per-type value checks
  app/models.py          SQLAlchemy models
  app/schemas.py         Pydantic request/response models
  app/errors.py          {code, message} error responses
  tests/                 pytest suite
frontend/
  src/proxy.ts                     Cookie gate for /route53/*
  src/lib/api.ts                   fetch wrapper, useApi hook, shared types
  src/lib/use-shortcuts.ts         Single-key page shortcuts
  src/components/shell.tsx         AppLayout, side navigation, breadcrumbs, flashbar
  src/components/record-form.tsx   Create/edit record form
  src/app/login/                   Sign-in page
  src/app/route53/v2/...           Console pages (URLs mirror the real console)
  e2e/route53.spec.ts              Playwright journeys
```

## Database schema

```
users
  id             INTEGER PK
  username       VARCHAR(64) UNIQUE
  password_hash  VARCHAR(200)          -- "salt$pbkdf2-sha256"
  created_at     DATETIME

sessions
  token          VARCHAR(64) PK        -- random, sent as httpOnly cookie
  user_id        INTEGER FK users.id ON DELETE CASCADE
  expires_at     DATETIME

hosted_zones
  id                VARCHAR(32) PK     -- "Z" + 20 uppercase alphanumerics, like Route 53
  name              VARCHAR(255)       -- FQDN, lowercase, trailing dot ("example.com.")
  type              VARCHAR(8)         -- public | private
  comment           VARCHAR(256)
  caller_reference  VARCHAR(64)
  vpc_id, vpc_region VARCHAR NULL      -- private zones only
  created_at, updated_at DATETIME

records
  id              INTEGER PK
  zone_id         VARCHAR(32) FK hosted_zones.id ON DELETE CASCADE
  name            VARCHAR(255)         -- FQDN inside the zone
  type            VARCHAR(8)           -- A, AAAA, CAA, CNAME, MX, NS, PTR, SOA, SRV, TXT
  ttl             INTEGER
  record_values   JSON                 -- list of normalized values
  routing_policy  VARCHAR(16)          -- 'simple'
  created_at, updated_at DATETIME
  UNIQUE (zone_id, name, type)
```

- A zone's record count is computed with a subquery at read time and never stored, so it cannot drift.
- Foreign keys are enforced: `PRAGMA foreign_keys=ON` is set on every connection, so deleting a zone deletes its records.
- Names and values are normalized before saving (lowercase, trailing dot, quoted TXT and CAA values). Duplicate checks therefore match the way DNS treats names.

## API overview

All endpoints are under `/api`. Every endpoint except login needs the `session` cookie. Errors return `{"code": "...", "message": "..."}` with status 400, 401, 404 or 409. Interactive docs are at `http://127.0.0.1:8000/docs`.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/login` | Body `{username, password}`. Sets the session cookie. Returns 401 `InvalidCredentials` on failure. |
| POST | `/auth/logout` | Deletes the session on the server and clears the cookie. Returns 204. |
| GET | `/auth/me` | Returns the current user, or 401. |
| GET | `/hosted-zones?search=&page=1&page_size=10` | Paged list `{items, total, page, page_size}`. Search covers name, description and ID. |
| POST | `/hosted-zones` | Body `{name, type?, comment?, vpc_id?, vpc_region?}`. Returns 201 with the zone and its `name_servers`. |
| GET | `/hosted-zones/{id}` | Returns the zone, or 404 `NoSuchHostedZone`. |
| PATCH | `/hosted-zones/{id}` | Body `{comment}`. Only the description is editable. |
| DELETE | `/hosted-zones/{id}` | Returns 204, or 400 `HostedZoneNotEmpty`. |
| GET | `/hosted-zones/{id}/records?search=&type=&page=1&page_size=50` | Paged list. Apex records come first. |
| POST | `/hosted-zones/{id}/records` | Body `{name, type, ttl?, values[]}`. `name` may be relative (`www`), empty or `@` for the apex, or a full FQDN. Returns 201, 400 `InvalidInput` or 409 `RecordAlreadyExists`. |
| GET | `/hosted-zones/{id}/records/{rid}` | Returns one record. |
| PATCH | `/hosted-zones/{id}/records/{rid}` | Body `{ttl?, values?}`. Name and type are fixed, as in the console. |
| DELETE | `/hosted-zones/{id}/records/{rid}` | Returns 204, or 400 `CannotDeleteDefaultRecord` for the apex NS/SOA records. |
| POST | `/hosted-zones/{id}/import` | Body `{zone_file}` (BIND text). Returns 201 `{created}`, 400 `InvalidZoneFile` with the line number, or 409 `RecordAlreadyExists`. Nothing is saved on error. |
| GET | `/hosted-zones/{id}/export?format=bind\|json` | Downloads the zone as `<zone>.zone` or `<zone>.json`. |
| GET | `/health` | Liveness check. |

## Deployment

Step by step: [SETUP_GUIDE.md](SETUP_GUIDE.md), Parts 3 and 4 (Railway for the backend, Vercel for the frontend).

- **Frontend:** Vercel or any Node host. Set `BACKEND_URL` to the public backend URL before `next build`.
- **Backend:** built from `backend/Dockerfile` on any host with a **persistent disk** for the SQLite file, such as Railway or Fly.io with a volume. Set `DATABASE_URL=sqlite:////data/route53.db` and `COOKIE_SECURE=true`. Hosts with an ephemeral disk wipe the data on each deploy.

## Known limitations

- Routing policies other than Simple and alias records are shown in the UI to match the console but are not implemented.
- Zone file import does not support `$INCLUDE`, `$GENERATE` or record types outside the 9 above.
- Real IAM, accounts and billing are not implemented.
- Authentication is a mock with one seeded user. It is still built safely: passwords are hashed and sessions are revocable on the server.

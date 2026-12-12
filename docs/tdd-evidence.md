# TDD evidence: Route 53 console clone

**Source plan:** the inline `/plan` output for the assignment (Phases 1–7). Built in 3 TDD cycles: the core app, then the Phase 6 bonus items (zone files and keyboard shortcuts), then zone file hardening (compound TTLs, untested parser branches).

## User journeys

1. As a user, I sign in with the demo account, and pages stay protected until I do.
2. As a user, my session survives a reload, and signing out ends it on the server.
3. As a user, I list, search, page through, create, edit and delete hosted zones.
4. As a user, I create, search, filter by type, edit and delete DNS records of the 9 supported types, and invalid values are rejected with a clear message.
5. As a user, I cannot delete a zone that still has records, nor its default NS/SOA records.
6. As a user, the sections outside this clone's scope show a "Coming soon" page.
7. As a user, I paste a BIND zone file to add its records to a zone. A file with any bad line adds nothing and names the line.
8. As a user, I download a zone's records as a BIND zone file or as JSON.
9. As a user, I press `/` to focus the search box and `c` to start creating, without leaving the keyboard.

## RED / GREEN log

| Stage | Commit | Command | Result |
|-------|--------|---------|--------|
| Backend RED | `326b6ef` | `uv run pytest` | `ModuleNotFoundError: No module named 'app.db'`: no implementation yet |
| Backend GREEN | `4f43619` | `uv run pytest --cov=app` | `84 passed`, coverage 96% |
| Frontend RED | `55b1002` | `pnpm exec playwright test` | `7 failed`: no `/login` redirect, `Username` field not found |
| Frontend GREEN | `41f758d` | `pnpm exec playwright test` | `7 passed`; `tsc --noEmit`, `eslint` and `next build` clean |
| Zone files + shortcuts RED | `65354a6` | `uv run pytest`; `pnpm exec playwright test` | `ModuleNotFoundError: No module named 'app.bind'`; `test_zonefile.py` 9 failed; 3 new e2e tests failed (no "Import zone file" button, `/` did not focus search), 7 existing passed |
| Zone files + shortcuts GREEN | `a29edb8` | `uv run pytest --cov=app`; `pnpm exec playwright test` | `105 passed`, coverage 97%; `10 passed`; `tsc --noEmit`, `eslint` and `next build` clean |
| Zone file hardening RED | `4c0eaaf` | `uv run pytest` | `4 failed, 110 passed`: 3 compound TTLs rejected as `invalid directive '$TTL 1h30m'`; `www A ) 192.0.2.1 (` did not raise |
| Zone file hardening GREEN | `7a7cefb` | `uv run pytest --cov=app`; `pnpm exec playwright test` | `114 passed`, coverage 98%; `10 passed` |

Test-only fixes made during GREEN, none of which weaken an assertion:

- The record search test used the term "host", which also matched the SOA value `awsdns-hostmaster`. The hosts were renamed to `web{i}`.
- Playwright was moved from `127.0.0.1` to `localhost`, because Next dev blocks its HMR/dev assets for the `127.0.0.1` origin and the pages never hydrated.
- Two error-text locators now use `exact: true`. Cloudscape also renders each error in a hidden screen-reader live region.
- The type-filter locator now targets the trigger button by role. Cloudscape gives the closed listbox the same label.

## What the tests guarantee

| # | Guarantee | Test | Type | Result |
|---|-----------|------|------|--------|
| 1 | Domain names are lowercased and given one trailing dot. Bad labels, lengths and empty names are rejected. | `backend/tests/test_validators.py::TestNormalizeDomain` | unit | PASS |
| 2 | Record names resolve relative, apex (`""`/`@`), absolute and wildcard forms. Names outside the zone are rejected. | `test_validators.py::TestNormalizeRecordName` | unit | PASS |
| 3 | Each record type's values are validated and normalized: A, AAAA, CNAME (exactly 1), MX, SRV, TXT ≤255, CAA tags and flags, SOA. | `test_validators.py::TestNormalizeValues` | unit | PASS |
| 4 | Login sets an httpOnly session. A wrong password or user gives 401. Logout revokes the token on the server. A forged token gives 401. | `backend/tests/test_auth.py` | integration | PASS |
| 5 | Zone and record endpoints reject requests without a session. | `test_auth.py::test_protected_endpoints_require_auth` | integration | PASS |
| 6 | Creating a zone normalizes the name, assigns a `Z…` ID and adds 4 NS values plus the SOA record. | `backend/tests/test_zones.py::test_create_public_zone_…` | integration | PASS |
| 7 | Zone search covers name and description, results are sorted by name, pagination works, and a bad page size gives 400. | `test_zones.py::test_list_zones_*` | integration | PASS |
| 8 | Only the zone description is editable. Deleting a zone with user records gives `HostedZoneNotEmpty`. | `test_zones.py::test_update_zone_comment_only`, `::test_delete_zone_*` | integration | PASS |
| 9 | Record create applies defaults and normalization. A duplicate name+type gives 409. A CNAME cannot be at the apex or share a name with another record. | `backend/tests/test_records.py` | integration | PASS |
| 10 | Record list sorts the apex first and supports search by name or value, the type filter and pagination. A record in another zone gives 404. | `test_records.py::test_list_records_*`, `::test_update_record_in_other_zone_is_404` | integration | PASS |
| 11 | The apex NS/SOA records cannot be deleted but can be edited. Deleting a zone cascades to its records. | `test_records.py::test_default_apex_records_…`, `::test_deleting_zone_removes_its_records` | integration | PASS |
| 12 | The seed data is valid and seeding twice adds nothing. | `backend/tests/test_seed.py` | integration | PASS |
| 13 | Visitors without a session are redirected to sign-in, a bad password shows an error, and the session survives a reload and ends at sign-out. | `frontend/e2e/route53.spec.ts` › authentication | e2e | PASS |
| 14 | The zone list shows seeded data. A zone can be created, edited, found by search and deleted (typing `delete` to confirm). An invalid domain shows the API error. | `route53.spec.ts` › hosted zones | e2e | PASS |
| 15 | Records can be created (A, MX), an invalid IPv4 is rejected, the type filter and search work, the zone delete guard surfaces, and records can be edited from the details panel and deleted. | `route53.spec.ts` › records | e2e | PASS |
| 16 | Placeholder navigation shows a "Coming soon" page. | `route53.spec.ts` › placeholder sections | e2e | PASS |
| 17 | The BIND parser handles `$ORIGIN`, `$TTL` units, comments, `( )` grouping and inherited owners. It merges lines into record sets, qualifies names in RDATA and skips SOA and apex NS. | `backend/tests/test_bind.py` | unit | PASS |
| 18 | Bad zone files fail with `Line N: …` for an unknown type or class, `$INCLUDE`, a missing value, no owner to inherit and unbalanced parentheses. | `test_bind.py` (parametrized errors) | unit | PASS |
| 18a | A `)` that closes more than was opened is an error even when a later `(` on the same line balances the count. `$GENERATE` and other unknown directives are rejected. | `test_bind.py` (parametrized errors) | unit | PASS |
| 18b | TTLs accept plain seconds and BIND compound units (`1h30m`, `1D12H`, `1w2d3h4m5s`) in `$TTL` and on records. Escaped quotes inside TXT strings stay data. | `test_bind.py::test_accepts_compound_ttls_*`, `::test_escaped_quotes_inside_txt_are_kept` | unit | PASS |
| 19 | Export writes a BIND file that parses back to the same records. | `test_bind.py` (round-trip) | unit | PASS |
| 20 | Import is atomic: one bad line, a clash with an existing record (409) or a CNAME clash inside the file adds nothing. An empty file gives 400. | `backend/tests/test_zonefile.py` | integration | PASS |
| 21 | Export returns BIND or JSON as a download named after the zone. A bad format gives 400, an unknown zone 404, and no session 401. | `test_zonefile.py` | integration | PASS |
| 22 | A zone file pasted in the UI adds its records, and both export formats download. A failing line shows its error. | `route53.spec.ts` › zone files | e2e | PASS |
| 23 | `/` focuses the search box and `c` opens the create page. | `route53.spec.ts` › keyboard shortcuts | e2e | PASS |

## Coverage

`uv run pytest --cov=app`: 98% of the backend (114 tests); `bind.py` and `validators.py` are at 100%. Uncovered lines are the startup lifespan in `main.py` and `get_db`, which tests override. The frontend is covered by the 10 Playwright journeys; there are no frontend unit tests, because almost all of its logic is Cloudscape wiring that the journeys exercise end to end.

## Known gaps

- A zone file line holding only `(` now opens a group instead of being skipped (a side effect of the parenthesis fix). No test pins this; such a file still fails, with a different message.
- The app is not deployed. A hosting account is needed (see the README's Deployment section).

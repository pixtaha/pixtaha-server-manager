# Upgrade report: `upgrade/major`

Branch `upgrade/major`, based on `main` at 75dec41. Nothing was deployed, no migration was applied,
no real database or server was contacted. Everything below was run locally against the production
build, in sample mode and in live mode against a local stand-in database (PGlite with all migrations).

## What changed
| Area | Before | After |
|---|---|---|
| Add server | Mock in production too: fake token, `get.pixtaha.example`, "waiting" never ends | Real pinned install command (no secret in it), page turns to Connected when the first report arrives, draft survives reload |
| Alerts: Acknowledge | Browser state only, lost on reload | Saved (`POST /api/alerts`, migration 0009), optimistic with rollback and a reason; Mute kept for sample mode only |
| Failures | White unstyled 404, raw framework error on a database outage, no loading state | Styled not-found, error screen with retry (manual, every 20 s, on reconnect), skeleton within one frame of a tap |
| Database calls per page | `sm_fleet` twice + one `sm_server` per server on every page (layout badge) | One `sm_fleet` per request, zero per-server calls (Alerts: one `sm_alerts` call with 0009) |
| Reports | 300 newest, filtered in the browser, extra "Open" button per row | 120 per step with "Show older reports", filter in the database, whole row is the link |
| Touch | 21 controls under 32 px on Alerts, 12 on Reports | Every control at least 44 px on touch screens (tested) |
| Arabic data | System fallback font, direction of the English UI | IBM Plex Sans Arabic (downloaded only when needed), each text block takes its own direction |
| Contrast | Offline rows dimmed with opacity: 3.4:1 on small text | Dimmed by color tokens: passes 4.5:1 |
| Checks | typecheck, build, auth script | + ESLint, 7 unit / migration tests, 30 browser tests at 390 and 1440 px |

## Numbers
Lighthouse mobile with applied throttling (slow 4G, 4x slower CPU), two runs each, same machine,
back to back. Sample mode, production build.

| Page | LCP before | LCP after | CLS after | Target |
|---|---|---|---|---|
| Fleet | 3.22 / 3.11 s | 2.01 / 1.87 s | 0.008 | < 2.5 s, < 0.1 |
| Server | 3.37 / 3.15 s | 1.94 / 1.91 s | 0.001 | |
| Alerts | 3.35 / 3.08 s | 1.88 / 1.83 s | 0.001 | |
| Reports | 3.00 / 3.00 s | 1.92 / 1.81 s | 0.001 | |
| Sign in | 1.44 / 1.43 s | 1.48 / 1.49 s | 0 | |

- Cause of the slow LCP: the entry animation started every block at opacity 0 with up to 250 ms delay.
- Interaction latency (worst event duration under 4x CPU throttle, phone viewport; stands in for INP,
  which needs field data): 32 to 112 ms after (32 to 128 ms before). Target < 200 ms.
- Tap to visible feedback on navigation with a database delayed by 1.5 s: 26 to 46 ms. Target < 100 ms.
- Accessibility score 100 on all five pages, before and after.
- Lighthouse with simulated throttling is bimodal for both builds (about 0.8 s or about 3.1 s per run):
  the simulation ties the largest paint to script execution when React reveals streamed content
  300 ms after the shell. The applied-throttling numbers above are the measured ones.

Database calls per page view (live mode, 13 servers, counted by the stand-in):

| Page | Before | After |
|---|---|---|
| Fleet | 2 x `sm_fleet` + 13 x `sm_server` | 1 x `sm_fleet` |
| Alerts | 2 x `sm_fleet` + 26 x `sm_server` | 1 x `sm_fleet` + 1 x `sm_alerts` |
| Reports | 1 x `sm_fleet` + 13 x `sm_server` + `sm_reports` | 1 x `sm_fleet` + `sm_reports` |

("Before" is read from the code path, not measured; "after" is asserted by a test.)

## Not done or not tested, and why
- **Real devices, Safari / iOS, the installed PWA**: only headless Chrome at 390 and 1440 px.
- **Real Supabase / PostgREST**: the stand-in runs the real SQL but is not PostgREST. In particular
  the hub relies on PostgREST answering 404 for a missing function (to say "0009 not applied").
- **Passkey sign-in**: not exercised (no authenticator in the test browser). Password + TOTP, backup
  code screen, invite, wrong password, wrong code and signed-out access are tested. Auth code was not changed.
- **`install.sh --hostname` on a real server**: syntax-checked and unit-tested only.
- **Slowest queries on real data**: not measured (dev only). `sm_fleet` still returns every server's
  full payload (about 74 KB for 4 servers); listed as a suggestion.
- **Server-side Mute**: not built (nothing reads it); it is no longer offered in live mode.
- **HTTP status of not-found pages** is now 200: pages stream behind the loading state, so the
  not-found arrives in the body. The hub is `noindex`; nothing depends on the status.
- ESLint passes with 5 warnings (`react-hooks/set-state-in-effect`, `purity`) in existing code that
  restores browser-only state after mount; kept visible instead of rewritten.

## Decisions for Taha
1. **Apply migration 0009?** Until then: Acknowledge shows "Not saved: migration 0009", and the
   Alerts page uses the old one-call-per-server path. Everything else works without it.
2. **Acknowledge semantics**: an acknowledged issue that resolves and later returns under the same key
   comes back acknowledged (`ingest_report` was not changed). Clear it on return instead?
3. **Mute**: removed from the live Alerts page because it never did anything server-side. Build a real
   one (with the Telegram flow) or leave it out?
4. **`HUB_COLLECTOR_WEBHOOK_URL`** in Vercel: with it the install command is complete; without it the
   installer asks for the webhook URL.
5. **Authenticator codes can be reused inside their 90-second window** (existing behavior; needs a
   "last used step" per user to close). Low risk behind password + rate limits; say if it should be closed.
6. **Shared report token**: Add server still relies on the one shared token typed on the server.
   Per-server one-time tokens are in SUGGESTIONS.md.

## Deploy
1. Read the diff, merge `upgrade/major` into `main` (Vercel deploys the hub from `main`).
   Pushing the branch already made Vercel build a preview of it (behind Vercel SSO; fails closed
   without `HUB_SECRET`).
2. Optional: set `HUB_COLLECTOR_WEBHOOK_URL` in the Vercel project (Production).
3. Migration 0009 on the Supabase host, in a quiet time: fresh backup first, then apply
   `supabase/migrations/0009_ack_issues.sql` with `psql -v ON_ERROR_STOP=1` as `postgres`.
   Additive; hub and migration can go in either order.
4. Check: sign in, Fleet, Alerts -> acknowledge one issue -> reload, Add server -> command appears.

## Rollback
- Hub: Vercel Instant Rollback to the deployment that is in production today, or revert the merge commit.
- Migration 0009: the rollback block at the top of the file (drops two functions and one column, then
  re-run the `sm_fleet` part of 0008). No data is lost: acknowledgements are a timestamp column that
  existed before.
- Collector: `install.sh` only gained an optional flag; servers already installed are not affected.

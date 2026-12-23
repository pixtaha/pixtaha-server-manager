# Upgrade plan: branch `upgrade/major`

Started 2026-12-23. Taha is away; decisions are made here and the reasons written down.

## Goal as understood
Server Manager gives Taha (Pixtaha, one operator today, clients later) one place to see every server,
container, image and service he runs for himself and his clients, tells him what needs attention and
what to do about it, and stays strictly read-only on the servers. The hub (`hub/`, Next.js on Vercel)
is the product surface; the collector, n8n flows and the Supabase schema feed it.

Who uses it: Taha, mostly from his phone (installed PWA) and his Mac. One role today: a signed-in
operator (passkey, or password + TOTP). There is no client role yet, so "every user role" means:
signed-out visitor, operator with unfinished setup, signed-in operator.

## Core journeys
1. Sign in (passkey / password + TOTP / backup code) and first-time setup.
2. Morning check: Fleet -> worst server -> "Needs attention" -> act (Accept a risk, Re-check now).
3. Alerts: see what is open across the fleet, grouped, acknowledge what is known.
4. Add a server: details -> install command -> first heartbeat arrives.
5. Look back: Daily reports history and the Supabase keep-alive page.

## Where it stands (baseline, sample mode, production build, commit 75dec41)
- Build, typecheck, `check-auth.mjs` (auth fails closed) and the collector tests pass.
  There is no lint script and no browser test of any journey.
- Lighthouse mobile (simulated mid-range phone, slow 4G), a11y 100 on every page:
  | Page | Perf | LCP | CLS | TBT |
  |---|---|---|---|---|
  | Fleet | 86 | 3.04 s | 0 | 336 ms |
  | Server | 94 | 2.52 s | 0 | 188 ms |
  | Alerts | 91 | 2.79 s | 0 | 239 ms |
  | Reports | 89 | 2.95 s | 0 | 269 ms |
  | Login | 92 | 2.63 s | 0 | 233 ms |
- Screenshots: 18 screens at 390 px and 1440 px (kept outside the repo, attached to the final report).
- The visual identity (warm dark surface, terracotta accent, IBM Plex, status = icon + label) is good and
  consistent. It is evolved, not replaced.

### Finished
Sign-in and setup, Fleet, Server detail (live numbers, Accept, Re-check), Daily reports, Supabase page, PWA.

### Broken or missing (ordered by user impact)
1. **Add server is a mock even in production.** The token is random bytes made in the browser, the
   install URL is `get.pixtaha.example`, and "Waiting for first heartbeat" never resolves. Journey 4
   cannot be completed from the hub.
2. **Acknowledge / Mute in Alerts are not saved.** They live in React state, vanish on reload, and the
   page says nothing about that in live mode. Journey 3 looks done and is not.
3. **No error, not-found or loading screens.** A 404 renders the unstyled white Next.js page inside a
   broken shell; a Supabase outage (the database host hard-stopped twice in November) throws the raw
   framework error page. No retry, no explanation.
4. **N+1 on every page.** The app layout calls `getAlerts()` only to count open alerts; that runs
   `sm_fleet` plus one `sm_server` per server on every navigation, and `sm_fleet` is then fetched again
   by the page itself. With 30 servers that is 32+ RPCs per page view.
5. LCP is over 2.5 s on four of five pages: the entry animation starts every block at opacity 0 with
   up to 250 ms delay, and fonts are discovered late.
6. Live poll failures are silent on Fleet (numbers freeze with no hint).
7. Mobile: 21 tap targets under 32 px on Alerts, 12 on Reports; report cards waste a row on a
   duplicate "Open" button. (An earlier note here said the desktop sidebar scrolls away: that was a
   full-page screenshot artifact, the sidebar is sticky. Same for the blank fleet table in the first
   desktop screenshot.)
8. Reports list has a hard limit of 300 and no paging (4 servers already send ~290 refresh reports a
   day; verify what `sm_reports` returns).
9. Arabic text (client names, n8n workflow names) falls back to a system font; the Latin-only Plex
   subset has no Arabic glyphs.
10. Sample mode shows "Last heartbeat 49d ago" with a green dot on Server detail (sample dates vs real clock).

## Plan
### Stage 1: foundations
- 1a Error boundary, not-found, loading skeletons for `(app)` and a global error page. Messages say
  what happened and what to do.
- 1b Add server, real: the hub builds the real install command (pinned commit, client, env, webhook and
  live URL from env names; the token is never in the page: the installer asks for it without echo), then
  polls for the new hostname and shows the connected state with a link. No migration needed.
- 1c Acknowledge persisted: migration `0009_ack_issues.sql` (additive, written, **not applied**), API
  route, optimistic UI with rollback on failure. Until 0009 is applied the hub says so instead of
  pretending. Mute stays sample-only (it never did anything on the server side; see Decisions).
- 1d Remove the N+1: one cached `sm_fleet` per request, open count from it.
### Stage 2: UX
- One primary action per screen; live-poll "connection lost" state; forms keep typed values
  (Add server and Supabase project name survive reload); tap targets >= 44 px on touch.
- Reports: compact mobile rows, day paging.
### Stage 3: design system
- Document the system (`docs/upgrade/DESIGN-SYSTEM.md`), move repeated inline styles to classes,
  sticky sidebar, Arabic-capable font stack with `dir="auto"` on user data.
### Stage 4: speed
- Preload the two text fonts, entry animation without opacity 0 above the fold, re-measure.
### Stage 5: verification
- ESLint, unit tests for the data layer (RPC count, status logic), Playwright journeys at 390 and 1440,
  edge cases (empty, long text, Arabic, invalid input, signed-out access, slow network).

## Not applicable, replaced
- "Interface in Arabic": the hub UI is English by a standing project rule (CLAUDE.md). Replaced by:
  logical CSS only, Arabic data renders in a proper Arabic face, numbers and hostnames stay LTR.
- "Every user role": one role exists. Replaced by the three access states above.
- "Timings for the slowest API calls and queries" on real data: not measured. Hitting the production
  database from here is outside the limits (dev only). Replaced by RPC counts per page (deterministic)
  and query review of the SQL functions.

## Limits kept
No deploy, no migration applied, no data change, no merge to main, no force push, no messages to
anyone. Pushing this branch makes Vercel build a preview; that is a build of this branch only (it is
behind Vercel SSO and fails closed without `HUB_SECRET`) and is called out in the report.

## Suggestions (not built)
See `SUGGESTIONS.md`.

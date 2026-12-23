# Server Manager hub

Next.js dashboard for Pixtaha Management, built from the Claude Design export (Pixtaha Design System).

Without `SUPABASE_URL` the hub runs on the fictional sample fleet (`src/lib/sample-data.ts`); with it, it reads the schema `server_manager` (see `.env.example`).

    npm install
    npm run dev        # http://localhost:3000, sample fleet
    npm run check      # lint, typecheck, build, auth check, unit + migration tests, browser journeys

Local "live" mode without touching any real database:

    node tests/dev-supabase.mjs   # in-process Postgres with every migration; prints the env to use

Preview states (sample mode): `/?state=empty`, `/?state=loading`, `/add?step=success`, `/login?state=wrong-code`.

Rules: no real server data (hostnames, IPs, ports) in this public repo; env vars by name only in `.env.example`.

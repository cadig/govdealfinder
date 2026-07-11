# GovDealFinder

A rebuild of govdealfinder.com: search and get email alerts for federal contract
opportunities from SAM.gov.

## Why this exists

The live site (as of 2026-07-09) is a Vite/React SPA whose backend (an Express
app on Google App Engine) calls `api.sam.gov/opportunities/v2/search` live, on
every user search. Right now that endpoint is returning `401 Unauthorized`
from SAM.gov (confirmed via `curl https://govdealfinder.com/api/opportunities/search`),
so search is completely broken for every visitor. Even when the key is valid,
SAM.gov's public API has a low daily request quota (historically ~1,000
requests/day per key) and a low burst rate limit — a site with any real
traffic will eventually rate-limit itself into the same failure mode. There's
no caching layer at all.

This rebuild fixes that architecturally: a **scheduled scraper** is the only
thing that ever talks to SAM.gov. It runs a handful of times a day, upserts
results into a database, and the **frontend only ever queries that database**.
User traffic can spike to any volume without touching SAM.gov's rate limits,
and search/filter is instant (indexed SQL) instead of proxied best-effort.

## Architecture

```
SAM.gov Opportunities API v2
        │ (a few requests, every 6h, GitHub Actions cron)
        ▼
   scraper/scrape.mjs  ──upserts──▶  Supabase Postgres  (opportunities, subscriptions, ...)
                                            ▲       │
                                    (RLS: read-only  │ read-only anon key
                                     anon SELECT,     │ + insert-only on subscriptions
                                     insert-only      │
                                     subscriptions)   ▼
                                       web/ (Vite + React SPA, static hosting)
                                            │
                                            ▼
                          browser queries Supabase directly via supabase-js
                          (no custom backend server — PostgREST is the API)

notifier/notify.mjs ──runs daily (GitHub Actions cron)──▶ reads subscriptions +
   new opportunities, sends digest email via Resend, records what's been sent
```

No custom Express/Node server is deployed anywhere. The "backend" is:
1. Supabase (Postgres + auto-generated REST API + Row Level Security + Edge Functions)
2. Two scheduled GitHub Actions jobs (scraper, notifier)
3. One small Supabase Edge Function (`send-confirmation`) for double opt-in email

This is deliberately boring/cheap: nothing here needs a server process running
24/7, so it fits comfortably inside free tiers.

## Repository layout

- `web/` — the frontend (Vite + React + TypeScript). Talks to Supabase directly.
- `scraper/` — Node script that pulls SAM.gov data into Supabase. Run on a schedule, never by users.
- `notifier/` — Node script that emails subscribers about new matches. Run daily.
- `supabase/migrations/0001_init.sql` — full DB schema, indexes, and RLS policies.
- `supabase/functions/send-confirmation/` — Edge Function that sends the opt-in confirmation email.
- `.github/workflows/` — the cron jobs for scraper and notifier.

## Data model

`opportunities` mirrors the fields SAM.gov's Opportunities API v2 actually
returns (confirmed by inspecting the live site's JS bundle): `notice_id`,
`title`, `solicitation_number`, `department`/`sub_tier`/`office` (parsed from
`fullParentPathName`), `notice_type`, `posted_date`, `response_deadline`,
`naics_code`, `set_aside_code`/`set_aside_description`, `active`, `ui_link`,
plus a `raw jsonb` column that stores the full original SAM.gov record so
nothing is ever lost even if the mapped columns don't cover a field you later
want.

`subscriptions` / `sent_notifications` / `scrape_state` support the alerting
and incremental-scraping logic — see `supabase/migrations/0001_init.sql` for
full detail and comments.

## What you need to do (free services)

Everything below is free-tier. Approximate order to set them up:

### 1. SAM.gov API key (required, free, but not same-day)

1. Getting a SAM.gov developer/API key requires full entity registration on
   SAM.gov as a legal business (this needs a UEI - Unique Entity ID), not
   just a personal SAM.gov login. Budget real time for this - it is a
   multi-step registration process, not an instant signup. Confirm current
   requirements directly on sam.gov, since federal registration processes
   change. See `TODO.md` for the note on this.
2. Once registered, go to your account's **API Keys** section (under your
   profile, "Get API Key") and copy the key.
3. You will *not* put this in the frontend. It only ever lives in a GitHub
   Actions secret (`SAM_API_KEY`), used by `scraper/scrape.mjs`.

### 2. Supabase project (required, free tier: 500MB DB, 5GB bandwidth/mo, 500K Edge Function invocations/mo)

1. Create a project at https://supabase.com (free tier, no credit card).
2. In the SQL Editor, paste and run `supabase/migrations/0001_init.sql`.
3. Grab from **Project Settings → API**:
   - `Project URL` → used as `SUPABASE_URL` everywhere.
   - `anon` public key → `VITE_SUPABASE_ANON_KEY` (frontend, safe to expose — RLS restricts it).
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (scraper + notifier only — **never** put this in the frontend or commit it).
4. Deploy the Edge Function (requires the Supabase CLI: `npm i -g supabase`):
   ```
   supabase login
   supabase link --project-ref <your-project-ref>
   supabase functions deploy send-confirmation
   supabase secrets set SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... RESEND_API_KEY=... FROM_EMAIL=... SITE_URL=...
   ```

### 3. Resend (required for email alerts, free tier: 3,000 emails/month, 100/day)

1. Create an account at https://resend.com.
2. Verify a sending domain (or use their shared test domain while developing).
3. Create an API key → this becomes `RESEND_API_KEY`.

### 4. Hosting the frontend (free)

Either works well for a static Vite build; pick whichever you already use:

- **Cloudflare Pages** (recommended — generous free tier, no cold starts, easy custom domain):
  - Connect the GitHub repo, set build command `npm run build` and output
    directory `dist`, with root directory `web/`.
  - Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
    in the Pages project settings.
- **Vercel**: same idea — root directory `web/`, framework preset "Vite",
  same two env vars.

Either way, the resulting URL becomes `SITE_URL` for the notifier and the
Edge Function's confirmation links.

### 5. GitHub Actions secrets (required for the two cron jobs)

> **The two workflow files are not live yet.** They're checked into
> `ops/workflows/` instead of `.github/workflows/` because of a token
> permission issue when this repo was first pushed. See `TODO.md` for the
> exact steps to make them live before the secrets below do anything.

In the repo's **Settings → Secrets and variables → Actions**, add:

| Secret | Used by |
|---|---|
| `SAM_API_KEY` | scrape.yml |
| `SUPABASE_URL` | scrape.yml, notify.yml |
| `SUPABASE_SERVICE_ROLE_KEY` | scrape.yml, notify.yml |
| `RESEND_API_KEY` | notify.yml |
| `FROM_EMAIL` | notify.yml (must be a verified Resend sender) |
| `SITE_URL` | notify.yml (your Cloudflare Pages/Vercel URL) |

Once those are set, `workflow_dispatch` lets you trigger the scraper manually
from the Actions tab to do the first backfill run, e.g.:

```
node scrape.mjs --from=2025-01-01 --to=2026-07-09
```

(Run this once locally or via a manual workflow dispatch with args if you
want history; the default cron run does date range `last successful run → now`,
starting 30 days back on the very first run.)

## Local development

This is an npm workspace (`web`, `scraper`, `notifier`). One install from the
repo root pulls in all three:

```
npm install
```

Then, from the repo root:

```
cp web/.env.example web/.env.local        # fill in VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
npm run dev                                # starts the frontend (Vite dev server)
```

To run the scraper or notifier manually (e.g. for the first backfill, or to
test email sending) instead of waiting on their GitHub Actions cron:

```
cp scraper/.env.example scraper/.env       # fill in SAM_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
node --env-file=scraper/.env --run scrape -w scraper
# or just: cd scraper && node --env-file=.env scrape.mjs

cp notifier/.env.example notifier/.env     # fill in SUPABASE_*, RESEND_API_KEY, FROM_EMAIL, SITE_URL
cd notifier && node --env-file=.env notify.mjs
```

`npm run build` (root) builds the frontend for deployment (`web/dist`).

## Rate-limit / quota safety notes

- The scraper caps itself at 10 pages (10,000 records) per date-window per
  run and sleeps ~1.1s between requests — well under SAM.gov's documented
  limits. If a run ever hits the cap, it logs a warning and picks up the rest
  next run (the cursor doesn't advance past what's actually been fetched... in
  the current MVP the cursor advances by wall-clock date, not by exact
  coverage, so if you expect a change to hit that cap regularly, tighten the
  cron interval instead of relying on the cap to self-heal).
- SAM.gov limits any single query to a 1-year `postedFrom`/`postedTo` window;
  `scraper/lib/sam.mjs#chunkDateRange` splits any longer request into
  compliant chunks automatically (used for manual backfills).

## What's intentionally not built (out of scope for this pass)

- User accounts / auth (saved searches are per-browser via `localStorage`,
  matching the original site's behavior inferred from its "Failed to parse
  saved searches" error string, which is characteristic of a `JSON.parse` on
  a `localStorage` value).
- Reconciling `active`/archived status outside of what SAM.gov reports on
  each pull (no separate "mark stale after N days unseen" job).
- A blog/educational content section (the live site has "Federal Contracting
  101", NAICS code guides, etc. — content, not functionality; add as static
  pages in `web/` whenever you have copy for it).

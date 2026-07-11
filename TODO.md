# TODO

## 1. Add the GitHub Actions workflow files (manual step required)

The two cron jobs that make this app work (`scrape` and `notify`) can't be
pushed via `git push` from this machine: the local `gh` CLI's stored OAuth
token doesn't have the `workflow` scope, and GitHub rejects any push that
touches `.github/workflows/*` without it. Rather than re-authing, the working
copies of both files are checked into `ops/workflows/` so nothing is lost.

To make them live:

1. Go to `https://github.com/cadig/govdealfinder`.
2. Click **Add file -> Create new file**.
3. For the filename, type `.github/workflows/scrape.yml` (the slashes
   auto-create the folders). Paste in the contents of
   [`ops/workflows/scrape.yml`](ops/workflows/scrape.yml) (drop the leading
   `# TODO:` comment block — that note is only relevant here, not in the live
   workflow).
4. Commit directly to `main`.
5. Repeat for `.github/workflows/notify.yml` using
   [`ops/workflows/notify.yml`](ops/workflows/notify.yml).
6. Back on this machine, run `git pull` to bring those two commits back into
   local history so `.github/workflows/` and `ops/workflows/` don't drift.
7. Once both are live, add the required repo secrets (Settings -> Secrets and
   variables -> Actions): `SAM_API_KEY`, `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `FROM_EMAIL`, `SITE_URL`
   — see the README's "GitHub Actions secrets" table.
8. Optionally: fix this properly by running
   `gh auth refresh -h github.com -s workflow` (requires approving in a
   browser) so future pushes touching workflows don't need this workaround.

## 2. SAM.gov API key — registration requirement

Per the user: getting a SAM.gov developer/API key requires registering as a
legal business entity on SAM.gov (full entity registration, which needs a
UEI), not just a personal SAM.gov login. Budget time for that registration
process before the scraper can run for real — it is not a same-day signup.
The README's "SAM.gov API key" section should be treated as a simplification;
confirm the current registration requirements on sam.gov directly, since
federal registration processes change.

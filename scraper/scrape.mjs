// Scheduled scraper: pulls new/changed SAM.gov opportunities into Supabase.
// Run by .github/workflows/scrape.yml on a schedule (default: every 6 hours).
// Never invoked by the frontend or by end-user requests.
//
// Usage:
//   node scrape.mjs                 # incremental: since last successful run
//   node scrape.mjs --from=2024-01-01 --to=2024-12-31   # manual backfill window
//
// Required env vars:
//   SAM_API_KEY            SAM.gov Opportunities API key (free, from api.data.gov)
//   SUPABASE_URL            e.g. https://xxxx.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY   service-role key (bypasses RLS; keep secret, CI-only)

import { createClient } from "@supabase/supabase-js";
import { chunkDateRange, fetchOpportunitiesInRange, mapSamRecordToRow } from "./lib/sam.mjs";

const SCRAPE_STATE_KEY = "incremental";
const DEFAULT_LOOKBACK_DAYS = 30; // first-ever run with no cursor

function parseArgs(argv) {
  const args = {};
  for (const arg of argv.slice(2)) {
    const match = arg.match(/^--([^=]+)=(.*)$/);
    if (match) args[match[1]] = match[2];
  }
  return args;
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required env var: ${name}`);
    process.exit(1);
  }
  return value;
}

async function main() {
  const args = parseArgs(process.argv);
  const apiKey = requireEnv("SAM_API_KEY");
  const supabaseUrl = requireEnv("SUPABASE_URL");
  const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  let from;
  let to;

  if (args.from) {
    from = new Date(args.from);
    to = args.to ? new Date(args.to) : new Date();
  } else {
    const { data: state } = await supabase
      .from("scrape_state")
      .select("last_posted_date")
      .eq("key", SCRAPE_STATE_KEY)
      .maybeSingle();

    to = new Date();
    if (state?.last_posted_date) {
      from = new Date(state.last_posted_date);
    } else {
      from = new Date();
      from.setUTCDate(from.getUTCDate() - DEFAULT_LOOKBACK_DAYS);
    }
  }

  console.log(`[scrape] window: ${from.toISOString().slice(0, 10)} -> ${to.toISOString().slice(0, 10)}`);

  const chunks = chunkDateRange(from, to);
  let totalUpserted = 0;

  for (const chunk of chunks) {
    console.log(
      `[scrape] fetching chunk ${chunk.from.toISOString().slice(0, 10)} -> ${chunk.to.toISOString().slice(0, 10)}`
    );

    await fetchOpportunitiesInRange({
      apiKey,
      from: chunk.from,
      to: chunk.to,
      onPage: async (records) => {
        const rows = records.map(mapSamRecordToRow);
        const { error } = await supabase.from("opportunities").upsert(rows, { onConflict: "notice_id" });
        if (error) throw new Error(`Supabase upsert failed: ${error.message}`);
        totalUpserted += rows.length;
        console.log(`[scrape]   upserted ${rows.length} (running total: ${totalUpserted})`);
      },
    });
  }

  if (!args.from) {
    const { error } = await supabase
      .from("scrape_state")
      .upsert(
        { key: SCRAPE_STATE_KEY, last_posted_date: to.toISOString().slice(0, 10), updated_at: new Date().toISOString() },
        { onConflict: "key" }
      );
    if (error) throw new Error(`Failed to update scrape_state: ${error.message}`);
  }

  console.log(`[scrape] done. total upserted: ${totalUpserted}`);
}

main().catch((err) => {
  console.error("[scrape] fatal error:", err);
  process.exit(1);
});

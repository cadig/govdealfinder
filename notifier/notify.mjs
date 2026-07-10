// Scheduled notifier: emails confirmed subscribers about new opportunities
// matching their saved filters. Run by .github/workflows/notify.yml (daily).
//
// Required env vars:
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   RESEND_API_KEY        free tier: resend.com (3,000 emails/month)
//   FROM_EMAIL             e.g. alerts@yourdomain.com (must be a verified Resend sender)
//   SITE_URL                e.g. https://govdealfinder.pages.dev

import { createClient } from "@supabase/supabase-js";

const MAX_MATCHES_PER_EMAIL = 25;

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required env var: ${name}`);
    process.exit(1);
  }
  return value;
}

function buildQuery(supabase, filters) {
  let query = supabase
    .from("opportunities")
    .select("notice_id, title, department, naics_code, set_aside_description, posted_date, response_deadline, ui_link")
    .eq("active", true)
    .order("posted_date", { ascending: false })
    .limit(200);

  if (filters.keyword) {
    query = query.ilike("title", `%${filters.keyword}%`);
  }
  if (Array.isArray(filters.naicsCodes) && filters.naicsCodes.length > 0) {
    query = query.in("naics_code", filters.naicsCodes);
  }
  if (filters.setAside) {
    query = query.eq("set_aside_code", filters.setAside);
  }
  if (filters.agency) {
    query = query.ilike("department", `%${filters.agency}%`);
  }

  return query;
}

function renderEmailHtml({ matches, siteUrl, unsubscribeToken }) {
  const rows = matches
    .map(
      (m) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb">
          <a href="${m.ui_link ?? `${siteUrl}/opportunity/${m.notice_id}`}" style="color:#1d4ed8;text-decoration:none;font-weight:600">${escapeHtml(m.title)}</a><br/>
          <span style="color:#6b7280;font-size:13px">
            ${escapeHtml(m.department ?? "")} ${m.naics_code ? `&middot; NAICS ${m.naics_code}` : ""}
            ${m.response_deadline ? `&middot; Deadline ${new Date(m.response_deadline).toLocaleDateString()}` : ""}
          </span>
        </td>
      </tr>`
    )
    .join("");

  return `
  <div style="font-family:Inter,Arial,sans-serif;max-width:640px;margin:0 auto">
    <h2>New contract opportunities matching your saved search</h2>
    <table style="width:100%;border-collapse:collapse">${rows}</table>
    <p style="margin-top:24px;color:#6b7280;font-size:12px">
      You're receiving this because you subscribed to alerts on GovDealFinder.
      <a href="${siteUrl}/unsubscribe?token=${unsubscribeToken}">Unsubscribe</a>
    </p>
  </div>`;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function sendEmail({ resendApiKey, fromEmail, to, subject, html }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: fromEmail, to, subject, html }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Resend send failed (${res.status}): ${body.slice(0, 500)}`);
  }
}

async function main() {
  const supabaseUrl = requireEnv("SUPABASE_URL");
  const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  const resendApiKey = requireEnv("RESEND_API_KEY");
  const fromEmail = requireEnv("FROM_EMAIL");
  const siteUrl = requireEnv("SITE_URL");

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const { data: subscriptions, error } = await supabase
    .from("subscriptions")
    .select("id, email, filters, unsubscribe_token")
    .eq("confirmed", true);

  if (error) throw new Error(`Failed to load subscriptions: ${error.message}`);

  console.log(`[notify] ${subscriptions.length} confirmed subscription(s)`);

  for (const sub of subscriptions) {
    const { data: candidates, error: queryError } = await buildQuery(supabase, sub.filters ?? {});
    if (queryError) {
      console.error(`[notify] query failed for subscription ${sub.id}:`, queryError.message);
      continue;
    }

    const { data: alreadySent } = await supabase
      .from("sent_notifications")
      .select("notice_id")
      .eq("subscription_id", sub.id);

    const sentIds = new Set((alreadySent ?? []).map((r) => r.notice_id));
    const fresh = candidates.filter((c) => !sentIds.has(c.notice_id)).slice(0, MAX_MATCHES_PER_EMAIL);

    if (fresh.length === 0) continue;

    console.log(`[notify] sending ${fresh.length} match(es) to ${sub.email}`);

    await sendEmail({
      resendApiKey,
      fromEmail,
      to: sub.email,
      subject: `${fresh.length} new contract opportunit${fresh.length === 1 ? "y" : "ies"} matching your search`,
      html: renderEmailHtml({ matches: fresh, siteUrl, unsubscribeToken: sub.unsubscribe_token }),
    });

    const { error: insertError } = await supabase
      .from("sent_notifications")
      .insert(fresh.map((m) => ({ subscription_id: sub.id, notice_id: m.notice_id })));
    if (insertError) console.error(`[notify] failed to record sent_notifications:`, insertError.message);

    await supabase.from("subscriptions").update({ last_notified_at: new Date().toISOString() }).eq("id", sub.id);
  }

  console.log("[notify] done.");
}

main().catch((err) => {
  console.error("[notify] fatal error:", err);
  process.exit(1);
});

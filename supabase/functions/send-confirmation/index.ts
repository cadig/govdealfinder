// Supabase Edge Function: sends the double-opt-in confirmation email.
// Invoked by the frontend (via supabase.functions.invoke) right after it
// inserts a row into `subscriptions`. Holds the Resend API key as a Supabase
// secret so it never reaches the browser.
//
// Deploy: supabase functions deploy send-confirmation
// Secrets: supabase secrets set RESEND_API_KEY=... FROM_EMAIL=... SITE_URL=...

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  try {
    const { subscriptionId } = await req.json();
    if (!subscriptionId) {
      return new Response(JSON.stringify({ error: "subscriptionId is required" }), { status: 400 });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: sub, error } = await supabase
      .from("subscriptions")
      .select("id, email, unsubscribe_token, confirmed")
      .eq("id", subscriptionId)
      .single();

    if (error || !sub) {
      return new Response(JSON.stringify({ error: "subscription not found" }), { status: 404 });
    }

    const siteUrl = Deno.env.get("SITE_URL")!;
    const confirmUrl = `${siteUrl}/confirm?token=${sub.unsubscribe_token}`;

    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto">
        <h2>Confirm your GovDealFinder alert</h2>
        <p>Click below to start receiving email alerts for your saved search.</p>
        <p><a href="${confirmUrl}" style="background:#1d4ed8;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">Confirm subscription</a></p>
        <p style="color:#6b7280;font-size:12px">If you didn't request this, ignore this email.</p>
      </div>`;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: Deno.env.get("FROM_EMAIL"),
        to: sub.email,
        subject: "Confirm your GovDealFinder contract alert",
        html,
      }),
    });

    if (!resendRes.ok) {
      const body = await resendRes.text().catch(() => "");
      return new Response(JSON.stringify({ error: `Resend failed: ${body}` }), { status: 502 });
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});

import { useState } from "react";
import { supabase } from "../lib/supabase";
import { SearchFilters } from "../lib/types";

export function SubscribeForm({ filters }: { filters: SearchFilters }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  async function subscribe(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    setErrorMessage("");

    const { data, error } = await supabase
      .from("subscriptions")
      .insert({ email, filters })
      .select("id")
      .single();

    if (error || !data) {
      setStatus("error");
      setErrorMessage(error?.message ?? "Could not save subscription");
      return;
    }

    const { error: fnError } = await supabase.functions.invoke("send-confirmation", {
      body: { subscriptionId: data.id },
    });

    if (fnError) {
      setStatus("error");
      setErrorMessage("Saved, but the confirmation email failed to send. Try again shortly.");
      return;
    }

    setStatus("sent");
  }

  if (status === "sent") {
    return <p className="subscribe-form__success">Check your inbox to confirm — we'll email you when new matching contracts are posted.</p>;
  }

  return (
    <form className="subscribe-form" onSubmit={subscribe}>
      <h3>Get contract alerts</h3>
      <p>Get emails when new contracts match your interests. No spam, ever. Only matching contract alerts.</p>
      <input
        type="email"
        required
        placeholder="Your email address"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <button type="submit" disabled={status === "sending"}>
        {status === "sending" ? "Subscribing..." : "Notify Me"}
      </button>
      {status === "error" && <p className="subscribe-form__error">{errorMessage}</p>}
    </form>
  );
}

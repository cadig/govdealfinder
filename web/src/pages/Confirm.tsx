import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";

export function ConfirmPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState<"checking" | "confirmed" | "error">("checking");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      return;
    }
    supabase.rpc("confirm_subscription", { p_token: token }).then(({ data, error }) => {
      setStatus(!error && data ? "confirmed" : "error");
    });
  }, [token]);

  return (
    <div className="page-message">
      {status === "checking" && <p>Confirming your subscription...</p>}
      {status === "confirmed" && <p>You're subscribed! We'll email you when new matching contracts are posted.</p>}
      {status === "error" && <p>This confirmation link is invalid or has already been used.</p>}
    </div>
  );
}

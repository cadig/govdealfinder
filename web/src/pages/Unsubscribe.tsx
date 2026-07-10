import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";

export function UnsubscribePage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState<"checking" | "done" | "error">("checking");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      return;
    }
    supabase.rpc("unsubscribe", { p_token: token }).then(({ data, error }) => {
      setStatus(!error && data ? "done" : "error");
    });
  }, [token]);

  return (
    <div className="page-message">
      {status === "checking" && <p>Processing...</p>}
      {status === "done" && <p>You've been unsubscribed. You won't receive further alerts.</p>}
      {status === "error" && <p>This unsubscribe link is invalid or already used.</p>}
    </div>
  );
}

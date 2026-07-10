import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { Opportunity, SearchFilters } from "../lib/types";
import { PAGE_SIZE } from "../lib/constants";

interface Result {
  opportunities: Opportunity[];
  total: number;
  loading: boolean;
  error: string | null;
}

export function useOpportunitySearch(filters: SearchFilters, page: number): Result {
  const [state, setState] = useState<Result>({ opportunities: [], total: 0, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setState((s) => ({ ...s, loading: true, error: null }));

      let query = supabase
        .from("opportunities")
        .select(
          "notice_id, title, solicitation_number, department, sub_tier, office, notice_type, posted_date, response_deadline, naics_code, set_aside_code, set_aside_description, active, ui_link, description",
          { count: "exact" }
        )
        .eq("active", true);

      if (filters.keyword.trim()) {
        query = query.ilike("title", `%${filters.keyword.trim()}%`);
      }
      if (filters.naicsCodes.length > 0) {
        query = query.in("naics_code", filters.naicsCodes);
      }
      if (filters.setAside) {
        query = query.eq("set_aside_code", filters.setAside);
      }
      if (filters.agency.trim()) {
        query = query.ilike("department", `%${filters.agency.trim()}%`);
      }

      switch (filters.sort) {
        case "deadline_soonest":
          query = query.order("response_deadline", { ascending: true, nullsFirst: false });
          break;
        case "deadline_latest":
          query = query.order("response_deadline", { ascending: false, nullsFirst: false });
          break;
        default:
          query = query.order("posted_date", { ascending: false });
      }

      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, error, count } = await query.range(from, to);

      if (cancelled) return;

      if (error) {
        setState({ opportunities: [], total: 0, loading: false, error: error.message });
        return;
      }

      setState({ opportunities: data ?? [], total: count ?? 0, loading: false, error: null });
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [filters, page]);

  return state;
}

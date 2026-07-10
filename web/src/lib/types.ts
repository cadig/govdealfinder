export interface Opportunity {
  notice_id: string;
  title: string;
  solicitation_number: string | null;
  department: string | null;
  sub_tier: string | null;
  office: string | null;
  notice_type: string | null;
  posted_date: string | null;
  response_deadline: string | null;
  naics_code: string | null;
  set_aside_code: string | null;
  set_aside_description: string | null;
  active: boolean;
  ui_link: string | null;
  description: string | null;
}

export type SortOrder = "deadline_soonest" | "deadline_latest" | "posted_newest";

export interface SearchFilters {
  keyword: string;
  naicsCodes: string[];
  setAside: string;
  agency: string;
  sort: SortOrder;
}

export const DEFAULT_FILTERS: SearchFilters = {
  keyword: "",
  naicsCodes: [],
  setAside: "",
  agency: "",
  sort: "posted_newest",
};

export interface SavedSearch {
  id: string;
  name: string;
  filters: SearchFilters;
  createdAt: string;
}

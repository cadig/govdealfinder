import { SearchFilters as Filters, SortOrder } from "../lib/types";
import { COMMON_NAICS_CODES, SET_ASIDE_OPTIONS } from "../lib/constants";

interface Props {
  filters: Filters;
  onChange: (filters: Filters) => void;
  onSave: () => void;
}

export function SearchFiltersBar({ filters, onChange, onSave }: Props) {
  return (
    <div className="filters">
      <input
        className="filters__keyword"
        type="text"
        placeholder="Search titles..."
        value={filters.keyword}
        onChange={(e) => onChange({ ...filters, keyword: e.target.value })}
      />

      <select
        value={filters.naicsCodes[0] ?? ""}
        onChange={(e) => onChange({ ...filters, naicsCodes: e.target.value ? [e.target.value] : [] })}
      >
        <option value="">Any NAICS Code</option>
        {COMMON_NAICS_CODES.map((n) => (
          <option key={n.code} value={n.code}>
            {n.label}
          </option>
        ))}
      </select>

      <select value={filters.setAside} onChange={(e) => onChange({ ...filters, setAside: e.target.value })}>
        {SET_ASIDE_OPTIONS.map((o) => (
          <option key={o.code} value={o.code}>
            {o.label}
          </option>
        ))}
      </select>

      <input
        type="text"
        placeholder="Agency (e.g. Department of Defense)"
        value={filters.agency}
        onChange={(e) => onChange({ ...filters, agency: e.target.value })}
      />

      <select value={filters.sort} onChange={(e) => onChange({ ...filters, sort: e.target.value as SortOrder })}>
        <option value="posted_newest">Newest Posted</option>
        <option value="deadline_soonest">Deadline Soonest</option>
        <option value="deadline_latest">Deadline Latest</option>
      </select>

      <div className="filters__actions">
        <button onClick={() => onChange({ ...filters })}>Apply Filters</button>
        <button
          className="secondary"
          onClick={() => onChange({ keyword: "", naicsCodes: [], setAside: "", agency: "", sort: "posted_newest" })}
        >
          Clear Filters
        </button>
        <button className="secondary" onClick={onSave}>
          Save Search
        </button>
      </div>
    </div>
  );
}

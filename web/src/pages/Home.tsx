import { useState } from "react";
import { SearchFiltersBar } from "../components/SearchFilters";
import { OpportunityList } from "../components/OpportunityList";
import { SavedSearches } from "../components/SavedSearches";
import { SubscribeForm } from "../components/SubscribeForm";
import { useOpportunitySearch } from "../hooks/useOpportunitySearch";
import { DEFAULT_FILTERS, SearchFilters } from "../lib/types";

export function HomePage() {
  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [page, setPage] = useState(0);
  const [pendingSave, setPendingSave] = useState<SearchFilters | null>(null);
  const { opportunities, total, loading, error } = useOpportunitySearch(filters, page);

  function updateFilters(next: SearchFilters) {
    setFilters(next);
    setPage(0);
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <SavedSearches
          onRun={updateFilters}
          pendingSave={pendingSave}
          onSaveHandled={() => setPendingSave(null)}
        />
        <SubscribeForm filters={filters} />
      </aside>

      <main className="main">
        <h1>Find Contracts</h1>
        <p className="subtitle">Search stored SAM.gov federal contract opportunities. Updated automatically every few hours.</p>
        <SearchFiltersBar filters={filters} onChange={updateFilters} onSave={() => setPendingSave(filters)} />
        <OpportunityList
          opportunities={opportunities}
          total={total}
          page={page}
          loading={loading}
          error={error}
          onPageChange={setPage}
        />
      </main>
    </div>
  );
}

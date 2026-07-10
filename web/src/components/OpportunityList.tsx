import { Opportunity } from "../lib/types";
import { OpportunityCard } from "./OpportunityCard";
import { PAGE_SIZE } from "../lib/constants";

interface Props {
  opportunities: Opportunity[];
  total: number;
  page: number;
  loading: boolean;
  error: string | null;
  onPageChange: (page: number) => void;
}

export function OpportunityList({ opportunities, total, page, loading, error, onPageChange }: Props) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (loading) return <div className="state-message">Searching stored contracts...</div>;

  if (error) {
    return (
      <div className="state-message state-message--error">
        Something went wrong loading results: {error}
      </div>
    );
  }

  if (opportunities.length === 0) {
    return <div className="state-message">No contracts match these filters yet. Try broadening your search.</div>;
  }

  return (
    <div>
      <p className="results-count">{total.toLocaleString()} matching contracts</p>
      <div className="opportunity-list">
        {opportunities.map((o) => (
          <OpportunityCard key={o.notice_id} opportunity={o} />
        ))}
      </div>
      <div className="pagination">
        <button disabled={page === 0} onClick={() => onPageChange(page - 1)}>
          Previous
        </button>
        <span>
          Page {page + 1} of {totalPages}
        </span>
        <button disabled={page + 1 >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}

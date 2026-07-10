import { Opportunity } from "../lib/types";

function formatDate(value: string | null) {
  if (!value) return "No deadline specified";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "No deadline specified" : d.toLocaleDateString();
}

export function OpportunityCard({ opportunity }: { opportunity: Opportunity }) {
  return (
    <article className="opportunity-card">
      <a
        className="opportunity-card__title"
        href={opportunity.ui_link ?? `https://sam.gov/opp/${opportunity.notice_id}/view`}
        target="_blank"
        rel="noreferrer"
      >
        {opportunity.title}
      </a>
      <div className="opportunity-card__meta">
        {opportunity.department && <span>{opportunity.department}</span>}
        {opportunity.naics_code && <span>NAICS {opportunity.naics_code}</span>}
        {opportunity.set_aside_description && <span>{opportunity.set_aside_description}</span>}
      </div>
      <div className="opportunity-card__footer">
        <span>Posted {formatDate(opportunity.posted_date)}</span>
        <span>Deadline {formatDate(opportunity.response_deadline)}</span>
        {opportunity.solicitation_number && <span>#{opportunity.solicitation_number}</span>}
      </div>
    </article>
  );
}

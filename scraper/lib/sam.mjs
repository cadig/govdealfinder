const BASE_URL = "https://api.sam.gov/opportunities/v2/search";
const PAGE_SIZE = 1000; // SAM.gov's documented max limit per request
const MAX_PAGES_PER_CHUNK = 10; // safety cap: 10k records per date-window per run
const REQUEST_DELAY_MS = 1100; // stay well under SAM.gov's burst rate limit

function toSamDate(date) {
  const d = date instanceof Date ? date : new Date(date);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${mm}/${dd}/${d.getUTCFullYear()}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * SAM.gov limits any single query to a 1-year posted-date window.
 * Split an arbitrary [from, to] range into <=365-day chunks.
 */
export function chunkDateRange(from, to, maxDays = 365) {
  const chunks = [];
  let start = new Date(from);
  const end = new Date(to);

  while (start <= end) {
    const chunkEnd = new Date(start);
    chunkEnd.setUTCDate(chunkEnd.getUTCDate() + maxDays - 1);
    if (chunkEnd > end) chunkEnd.setTime(end.getTime());
    chunks.push({ from: new Date(start), to: new Date(chunkEnd) });
    start = new Date(chunkEnd);
    start.setUTCDate(start.getUTCDate() + 1);
  }

  return chunks;
}

/**
 * Fetch every opportunity posted in [from, to], paging until SAM.gov stops
 * returning full pages or we hit the per-run safety cap.
 */
export async function fetchOpportunitiesInRange({ apiKey, from, to, onPage }) {
  let offset = 0;
  let total = Infinity;
  let pages = 0;

  while (offset < total && pages < MAX_PAGES_PER_CHUNK) {
    const url = new URL(BASE_URL);
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("postedFrom", toSamDate(from));
    url.searchParams.set("postedTo", toSamDate(to));
    url.searchParams.set("limit", String(PAGE_SIZE));
    url.searchParams.set("offset", String(offset));

    const res = await fetch(url.toString());
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `SAM.gov request failed (${res.status} ${res.statusText}): ${body.slice(0, 500)}`
      );
    }

    const data = await res.json();
    const records = data.opportunitiesData ?? [];
    total = data.totalRecords ?? records.length;

    if (records.length > 0) await onPage(records);

    offset += records.length;
    pages += 1;

    if (records.length < PAGE_SIZE) break; // last page
    await sleep(REQUEST_DELAY_MS);
  }

  if (pages >= MAX_PAGES_PER_CHUNK && offset < total) {
    console.warn(
      `[sam] hit MAX_PAGES_PER_CHUNK safety cap for window ${toSamDate(from)}-${toSamDate(to)}; ` +
        `${total - offset} records not yet fetched. They'll be picked up on a future run with a narrower window.`
    );
  }
}

export function mapSamRecordToRow(record) {
  return {
    notice_id: record.noticeId,
    title: record.title ?? "(untitled)",
    solicitation_number: record.solicitationNumber ?? null,
    department: record.fullParentPathName?.split(".")[0] ?? null,
    sub_tier: record.fullParentPathName?.split(".")[1] ?? null,
    office: record.fullParentPathName?.split(".").slice(-1)[0] ?? null,
    full_parent_path: record.fullParentPathName ?? null,
    notice_type: record.type ?? null,
    base_type: record.baseType ?? null,
    archive_type: record.archiveType ?? null,
    archive_date: record.archiveDate || null,
    posted_date: record.postedDate || null,
    response_deadline: record.responseDeadLine || null,
    naics_code: record.naicsCode ?? null,
    classification_code: record.classificationCode ?? null,
    set_aside_code: record.typeOfSetAside ?? null,
    set_aside_description: record.typeOfSetAsideDescription ?? null,
    active: (record.active ?? "Yes") === "Yes",
    ui_link: record.uiLink ?? null,
    description: typeof record.description === "string" ? record.description : null,
    place_of_performance: record.placeOfPerformance ?? null,
    point_of_contact: record.pointOfContact ?? null,
    award: record.award ?? null,
    resource_links: record.resourceLinks ?? null,
    raw: record,
    updated_at: new Date().toISOString(),
  };
}

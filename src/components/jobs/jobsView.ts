export type JobsView = "recommended" | "all";

const searchKeys = [
  "search", "countries", "country", "skills", "jobTypes", "isRemote",
  "datePosted", "page", "salaryMin", "salaryMax", "salaryByAgreement",
  "roleCategory", "seniority", "sortBy",
];

export function jobsViewFromLocation({ hash, search }: { hash: string; search: string }): JobsView {
  if (hash === "#all") return "all";
  if (hash === "#recommended") return "recommended";

  // Older links and skill pages can open filtered results without a hash.
  const params = new URLSearchParams(search);
  return searchKeys.some((key) => params.get(key)) ? "all" : "recommended";
}

const searchParam = { recommended: "recommendedSearch", all: "search" } as const;

export function jobsSearchTerm(view: JobsView, params: URLSearchParams) {
  return params.get(searchParam[view])?.trim() ?? "";
}

export function jobsSearchLocation(view: JobsView, params: URLSearchParams, term: string) {
  const next = new URLSearchParams(params);
  const key = searchParam[view];
  if (term.trim()) next.set(key, term.trim());
  else next.delete(key);
  if (view === "all") next.set("page", "1");
  return { search: next.toString(), hash: `#${view}` };
}

import type { Status } from "./types";

export type IpoFeed = "current" | "upcoming" | "past" | "bse_active" | "bse_upcoming";

/**
 * A scheduled listing date is not proof that trading started: closed issues remain
 * Closed until the exchange returns an actual listing signal or price.
 */
export function classifyFeedStatus({
  source,
  feedStatus,
  open,
  close,
  today,
}: {
  source: IpoFeed;
  feedStatus: string;
  open: number | null;
  close: number | null;
  today: number;
}): Status {
  const status = feedStatus.toLowerCase();
  if (/\blisted\b|listing completed|listed successfully/.test(status)) return "Listed";
  if (/\b(upcoming|not open|to be opened)\b/.test(status) || (open !== null && today < open))
    return "Upcoming";
  if (/\b(closed|expired|issue ended)\b/.test(status)) return "Closed";

  // These endpoints contain only currently open issues; date fields are missing on some rows.
  const currentFeed = source === "current" || source === "bse_active";
  if (currentFeed && (open === null || today >= open) && (close === null || today <= close))
    return "Live";
  if (/\b(open|active|live)\b/.test(status) && (close === null || today <= close)) return "Live";
  if (close !== null && today <= close)
    return open !== null && today >= open ? "Live" : "Upcoming";
  if ((source === "upcoming" || source === "bse_upcoming") && open === null && close === null)
    return "Upcoming";
  return "Closed";
}

import manual from "@/data/manual.json";
import type { Ipo, Status } from "./types";

/* ------------------------------ CONFIG ------------------------------ */

const NSE = "https://www.nseindia.com";
const HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) " +
    "AppleWebKit/537.36 (KHTML, like Gecko) " +
    "Chrome/124.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
};

const REGISTRARS: Record<string, string> = {
  kfintech: "https://ipostatus.kfintech.com/",
  "link intime": "https://linkintime.co.in/MIPO/Ipoallotment.html",
  bigshare: "https://ipo.bigshareonline.com/IPO_Status.html",
  skyline: "https://www.skylinerta.com/ipo.php",
  purva: "https://www.purvashare.com/queries/ipo-query/",
  cameo: "https://ipo.cameoindia.com/",
  maashitla: "https://maashitla.com/allotment-status/public-issues",
};
const DEFAULT_ALLOTMENT_URL = "https://www.bseindia.com/investors/appli_check.aspx";

type Manual = {
  gmp?: number;
  lotSize?: number;
  registrar?: string;
  listingDate?: string;
  listedAt?: number;
};
const MANUAL = manual as unknown as Record<string, Manual>;

/* ----------------------------- HELPERS ------------------------------ */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;

function pick(o: Raw, keys: string[]): unknown {
  for (const k of keys)
    if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
  return undefined;
}
function str(o: Raw, keys: string[]): string {
  const v = pick(o, keys);
  return v === undefined ? "" : String(v).trim();
}
function num(v: unknown): number {
  const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * NSE dates look like "17-Dec-2026" (sometimes "17-12-2026" or ISO).
 * Returns UTC-midnight ms.
 */
function parseDate(s: string): number | null {
  if (!s) return null;
  let m = s.match(/^(\d{1,2})[-\s/]([A-Za-z]{3})[a-z]*[-\s/,]*(\d{4})/);
  if (m) {
    const mi = MONTHS.findIndex((x) => x.toLowerCase() === m![2].toLowerCase());
    if (mi >= 0) return Date.UTC(+m[3], mi, +m[1]);
  }
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return null;
}
function fmtDate(ms: number | null): string {
  if (ms === null) return "TBA";
  const d = new Date(ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
function todayIST(): number {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
}
const DAY = 86400000;

function parsePriceBand(s: string): { low: number; high: number } {
  const nums = (s.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => n > 0);
  if (nums.length === 0) return { low: 0, high: 0 };
  return { low: nums[0], high: nums[nums.length - 1] };
}

/* ------------------------------ NSE I/O ----------------------------- */

async function getCookie(): Promise<string> {
  const r = await fetch(`${NSE}/market-data/all-upcoming-issues-ipo`, {
    headers: { ...HEADERS, Accept: "text/html,application/xhtml+xml" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const set = r.headers.getSetCookie?.() ?? [];
  return set.map((c) => c.split(";")[0]).join("; ");
}

async function nseGet(path: string, cookie: string): Promise<unknown> {
  const r = await fetch(`${NSE}${path}`, {
    headers: {
      ...HEADERS,
      Accept: "application/json, text/plain, */*",
      Referer: `${NSE}/market-data/all-upcoming-issues-ipo`,
      Cookie: cookie,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`NSE ${path} -> HTTP ${r.status}`);
  return r.json();
}

function toArray(j: unknown): Raw[] {
  if (Array.isArray(j)) return j as Raw[];
  if (j && typeof j === "object") {
    const o = j as Raw;
    for (const k of ["data", "Data", "issues", "records"])
      if (Array.isArray(o[k])) return o[k];
  }
  return [];
}

/** Find rows like {category, noOfTime, ...} anywhere inside the ipo-detail response. */
function findBidRows(j: unknown, out: Raw[] = []): Raw[] {
  if (Array.isArray(j)) {
    for (const x of j) {
      if (x && typeof x === "object" && "category" in x && "noOfTime" in x)
        out.push(x as Raw);
      else findBidRows(x, out);
    }
  } else if (j && typeof j === "object") {
    for (const v of Object.values(j as Raw)) findBidRows(v, out);
  }
  return out;
}

function subscriptionFromDetail(detail: unknown) {
  let retail = 0,
    snii = 0,
    bnii = 0,
    nii = 0;
  let retailSharesOffered = 0,
    retailSharesBid = 0,
    retailAppsApplied = 0,
    retailAppsReserved = 0;

  for (const row of findBidRows(detail)) {
    const cat = String(row.category ?? "").toLowerCase();
    const times = num(row.noOfTime);
    const offered = num(row.noOfSharesOffered);
    const bid = num(pick(row, ["noOfsharesBid", "noOfSharesBid"]));

    if (cat.includes("retail")) {
      retail =
        times || (offered > 0 && bid > 0 ? Math.round((bid / offered) * 100) / 100 : 0);
      retailSharesOffered = offered;
      retailSharesBid = bid;
      // Some NSE responses also carry application counts. We use them when present.
      retailAppsApplied = num(
        pick(row, [
          "noOfApplications",
          "totalApplications",
          "applications",
          "noOfApplication",
        ]),
      );
      retailAppsReserved = num(
        pick(row, ["reservedApplications", "noOfApplicationsReserved"]),
      );
    } else if (times && cat.includes("non") && cat.includes("institution")) {
      if (/above|more than|bnii|big/.test(cat)) bnii = times;
      else if (/small|snii|up to|upto|2\s*lakh/.test(cat)) snii = times;
      else nii = times;
    }
  }
  return {
    retailSub: retail,
    sniiSub: snii || nii,
    bniiSub: bnii || nii,
    retailSharesOffered: retailSharesOffered || undefined,
    retailSharesBid: retailSharesBid || undefined,
    retailAppsApplied: retailAppsApplied || undefined,
    retailAppsReserved: retailAppsReserved || undefined,
  };
}

/* ------------------------------ MAPPING ----------------------------- */

function build(raw: Raw, source: "current" | "upcoming" | "past"): Ipo | null {
  const symbol = str(raw, ["symbol", "Symbol"]);
  const name = str(raw, ["companyName", "company", "name", "Company Name"]);
  if (!symbol && !name) return null;

  const series = str(raw, ["series", "securityType", "Security Type"]);
  const category = /sme|^sm$/i.test(series) ? "SME" : "Mainboard";

  const open = parseDate(str(raw, ["issueStartDate", "issueStartDt", "startDate"]));
  const close = parseDate(str(raw, ["issueEndDate", "issueEndDt", "endDate"]));
  const m: Manual = MANUAL[symbol] ?? {};

  const listingMs = parseDate(str(raw, ["listingDate", "dateOfListing"]));
  const listingDate = m.listingDate ?? fmtDate(listingMs);

  const band = parsePriceBand(str(raw, ["issuePrice", "priceBand", "Price Band"]));
  const lotSize = m.lotSize ?? num(pick(raw, ["lotSize", "marketLot", "minBidQuantity"]));

  // Status is computed from dates (IST), not trusted from the feed
  const today = todayIST();
  let status: Status;
  if (open !== null && today < open) status = "Upcoming";
  else if (close !== null && today <= close && open !== null) status = "Live";
  else if (listingMs !== null && today >= listingMs) status = "Listed";
  else if (source === "past" && (close === null || today - close > 7 * DAY))
    status = "Listed";
  else status = "Closed";

  const sizeRaw = num(pick(raw, ["issueSize", "totalIssueSize"]));
  // NSE gives issue size in rupees; convert to crore when it is clearly in rupees
  const issueSizeCr = sizeRaw > 1e6 ? Math.round(sizeRaw / 1e7) : sizeRaw;

  const registrar = m.registrar ?? "Registrar";
  const regUrl =
    Object.entries(REGISTRARS).find(([k]) => registrar.toLowerCase().includes(k))?.[1] ??
    DEFAULT_ALLOTMENT_URL;

  const overall = num(pick(raw, ["noOfTime", "subscriptionTimes"]));

  return {
    id: `${symbol || name}-${series || "EQ"}`,
    name,
    category,
    status,
    exchange: category === "SME" ? "NSE Emerge" : "NSE",
    openDate: fmtDate(open),
    closeDate: fmtDate(close),
    listingDate,
    priceLow: band.low,
    priceHigh: band.high,
    lotSize,
    issueSizeCr,
    gmp: m.gmp ?? 0,
    registrar,
    allotmentUrl: regUrl,
    // overall figure is a fallback; detailed numbers are filled in later for open IPOs
    retailSub: overall,
    sniiSub: overall,
    bniiSub: overall,
    listedAt: m.listedAt || undefined,
  };
}

/* ------------------------------- MAIN ------------------------------- */

export async function getIpos(): Promise<{ ipos: Ipo[]; warnings: string[] }> {
  const warnings: string[] = [];
  const cookie = await getCookie();

  const settle = async (label: string, path: string) => {
    try {
      return toArray(await nseGet(path, cookie));
    } catch (e) {
      warnings.push(`${label}: ${(e as Error).message}`);
      return [];
    }
  };

  const fmt = (ms: number) => {
    const d = new Date(ms);
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    return dd + "-" + mm + "-" + d.getUTCFullYear();
  };
  const t = todayIST();
  const pastPath =
    "/api/public-past-issues?from_date=" +
    fmt(t - 45 * DAY) +
    "&to_date=" +
    fmt(t) +
    "&security_type=all";
  const [current, upcoming, past] = await Promise.all([
    settle("current", "/api/ipo-current-issue"),
    settle("upcoming", "/api/all-upcoming-issues?category=ipo"),
    settle("past", pastPath),
  ]);

  const map = new Map<string, Ipo>();
  for (const [rows, src] of [
    [past, "past"],
    [upcoming, "upcoming"],
    [current, "current"],
  ] as const) {
    for (const r of rows) {
      const ipo = build(r, src);
      if (ipo) map.set(ipo.id, ipo); // later sources (current) win
    }
  }

  // Category-wise subscription for IPOs that are open or just closed
  const needDetail = [...map.values()].filter(
    (i) => i.status === "Live" || i.status === "Closed",
  );
  await Promise.all(
    needDetail.map(async (ipo) => {
      const [symbol, series] = [ipo.id.replace(/-[^-]*$/, ""), ipo.id.split("-").pop()];
      try {
        const d = await nseGet(
          `/api/ipo-detail?symbol=${encodeURIComponent(symbol)}&series=${series}`,
          cookie,
        );
        const s = subscriptionFromDetail(d);
        if (s.retailSub || s.sniiSub || s.bniiSub) {
          Object.assign(ipo, s);
          // Reserved applications = retail shares reserved / lot size
          if (
            !ipo.retailAppsReserved &&
            ipo.retailAppsApplied &&
            s.retailSharesOffered &&
            ipo.lotSize > 0
          ) {
            ipo.retailAppsReserved = Math.floor(s.retailSharesOffered / ipo.lotSize);
          }
        }
      } catch {
        /* keep the overall figure */
      }
    }),
  );

  const order: Record<Status, number> = { Live: 0, Upcoming: 1, Closed: 2, Listed: 3 };
  const ipos = [...map.values()]
    .filter((i) => i.name && i.priceHigh > 0)
    .sort((a, b) => order[a.status] - order[b.status]);

  return { ipos, warnings };
    }

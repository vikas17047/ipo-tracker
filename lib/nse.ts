import manual from "@/data/manual.json";
import {
  ISSUE_SIZE_MIN_SOURCES,
  ISSUE_SIZE_TOLERANCE,
  LOT_SIZE_MIN_SOURCES,
} from "./config";
import { consensus, nseIssueCandidates, type Candidate } from "./consensus";
import { fetchAllSources } from "./sources";
import { slugify } from "./slug";
import type { BreakupRow, Ipo, Status } from "./types";
import { classifyFeedStatus, type IpoFeed } from "./ipo-status";
import {
  num,
  parseCr,
  pick,
  str,
  type Raw,
  nameKey,
} from "./text";

/* ------------------------------ CONFIG ------------------------------ */

const NSE = "https://www.nseindia.com";
const BSE_API = "https://api.bseindia.com/BseIndiaAPI/api/IPOList/w";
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
  lotSize?: number;
  issueSizeCr?: number;
  registrar?: string;
  listingDate?: string;
  allotmentDate?: string;
  listedAt?: number;
};
const MANUAL = manual as unknown as Record<string, Manual>;

/* ----------------------------- HELPERS ------------------------------ */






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

/** n working days aage (n>0) ya peeche (n<0); Sat/Sun skip, exchange holidays unknown. */
function addBusinessDays(ms: number, n: number): number {
  const step = n < 0 ? -1 : 1;
  let left = Math.abs(n);
  let d = ms;
  while (left > 0) {
    d += step * DAY;
    const wd = new Date(d).getUTCDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return d;
}
function fmtDMY(ms: number): string {
  const d = new Date(ms);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return dd + "-" + mm + "-" + d.getUTCFullYear();
}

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

async function bseGet(type: "Active" | "Upcoming"): Promise<unknown> {
  const r = await fetch(`${BSE_API}?strType=${type}`, {
    headers: {
      ...HEADERS,
      Accept: "application/json, text/plain, */*",
      Referer: "https://www.bseindia.com/",
      Origin: "https://www.bseindia.com",
    },
    next: { revalidate: 60 },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`BSE IPO feed (${type}) -> HTTP ${r.status}`);
  return r.json();
}

function toArray(j: unknown, depth = 0): Raw[] {
  if (Array.isArray(j)) return j.filter((row) => row && typeof row === "object") as Raw[];
  if (!j || typeof j !== "object" || depth > 4) return [];
  const o = j as Raw;
  const preferred = ["data", "Data", "issues", "records", "Table", "Table1", "Table2", "table", "IPOList", "ipoList"];
  for (const key of preferred) {
    const rows = toArray(o[key], depth + 1);
    if (rows.length) return rows;
  }
  for (const value of Object.values(o)) {
    const rows = toArray(value, depth + 1);
    if (rows.length) return rows;
  }
  return [];
}

async function mapConcurrent<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const item = items[next++];
        await work(item);
      }
    }),
  );
}

/** Find rows like {category, noOfTime, ...} anywhere inside the ipo-detail response. */
function findBidRows(j: unknown, out: Raw[] = []): Raw[] {
  if (Array.isArray(j)) {
    for (const x of j) {
      if (
        x && typeof x === "object" &&
        pick(x as Raw, ["category", "Category", "categoryName", "CategoryName"]) !== undefined &&
        pick(x as Raw, ["noOfTime", "NoOfTime", "subscription", "SubscriptionTimes"]) !== undefined
      ) out.push(x as Raw);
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
    nii = 0,
    qib = 0,
    overall = 0;
  let retailSharesOffered = 0,
    retailSharesBid = 0,
    retailAppsApplied = 0,
    retailAppsReserved = 0;
  let knownQib = false, knownNii = false, knownRetail = false, splitNii = false, knownSnii = false, knownBnii = false;
  const rows: Record<string, BreakupRow> = {};

  for (const row of findBidRows(detail)) {
    const cat = str(row, ["category", "Category", "categoryName", "CategoryName"]).toLowerCase();
    const offered = num(pick(row, ["noOfSharesOffered", "NoOfSharesOffered", "sharesOffered"]));
    const bid = num(pick(row, ["noOfsharesBid", "noOfSharesBid", "NoOfSharesBid", "sharesBid"]));
    const times =
      num(pick(row, ["noOfTime", "NoOfTime", "subscription", "SubscriptionTimes"])) ||
      (offered > 0 && bid > 0 ? Math.round((bid / offered) * 100) / 100 : 0);
    const put = (label: string) => {
      if (!rows[label]) rows[label] = { label, offered, bid, times };
    };

    if (/^(total|overall)/.test(cat.trim()) || cat.includes("total subscription")) {
      if (times) overall = times;
      put("Total");
    } else if (cat.includes("retail")) {
      knownRetail = true;
      retail = times;
      retailSharesOffered = offered;
      retailSharesBid = bid;
      // Kuch NSE responses me application count bhi hota hai; ho to use karte hain.
      retailAppsApplied = num(
        pick(row, ["noOfApplications", "totalApplications", "applications", "noOfApplication", "NoOfApplications"]),
      );
      retailAppsReserved = num(pick(row, ["reservedApplications", "noOfApplicationsReserved", "ReservedApplications"]));
      put("Retail");
    } else if (cat.includes("qualified") || /\bqibs?\b/.test(cat)) {
      knownQib = true;
      qib = times;
      put("QIB");
    } else if ((cat.includes("non") && cat.includes("institution")) || /\bnii\b/.test(cat)) {
      knownNii = true;
      if (/above|more than|bnii|big/.test(cat)) {
        splitNii = true;
        knownBnii = true;
        bnii = times;
        put("bNII");
      } else if (/small|snii|up to|upto|2\s*lakh/.test(cat)) {
        splitNii = true;
        knownSnii = true;
        snii = times;
        put("sNII");
      } else {
        nii = times;
        put("NII");
      }
    } else if (cat.includes("employee")) {
      put("Employee");
    }
  }
  const order = ["QIB", "bNII", "sNII", "NII", "Retail", "Employee", "Total"];
  const breakup = order.map((l) => rows[l]).filter((r): r is BreakupRow => !!r && (r.offered > 0 || r.bid > 0));
  return {
    overallSub: overall || undefined,
    retailSub: retail,
    sniiSub: snii,
    bniiSub: bnii,
    niiSub: nii || undefined,
    qibSub: knownQib ? qib : undefined,
    subscriptionKnown: { qib: knownQib, nii: knownNii, retail: knownRetail, splitNii, snii: knownSnii, bnii: knownBnii },
    breakup: breakup.length ? breakup : undefined,
    retailSharesOffered: retailSharesOffered || undefined,
    retailSharesBid: retailSharesBid || undefined,
    retailAppsApplied: retailAppsApplied || undefined,
    retailAppsReserved: retailAppsReserved || undefined,
  };
}


/* ------------------ issue size / lot size / allotment ------------------ */



/** NSE detail se kaccha (unconfirmed) data: ye sirf "candidates" hain, final value consensus se banti hai */
type Extra = {
  issueRaw: number[]; // unit ke bina number (shares / rupees / crore -- pata nahi)
  issueCr: number[]; // jahan text me "Cr/Lakh" likha tha
  lot: number[];
  minQty: number;
  allotMs?: number | null;
};

/** NSE ipo-detail JSON me {title/label, value} jodon ko dhundh kar info nikalta hai */
function kvPairs(j: unknown, out: Array<[string, string]> = []): Array<[string, string]> {
  if (Array.isArray(j)) {
    for (const x of j) kvPairs(x, out);
  } else if (j && typeof j === "object") {
    const o = j as Raw;
    const t = pick(o, ["title", "label", "name", "key", "heading"]);
    const v = pick(o, ["value", "val", "data"]);
    if (typeof t === "string" && v !== undefined && typeof v !== "object")
      out.push([t, String(v)]);
    for (const [k, v2] of Object.entries(o)) {
      if (typeof v2 !== "object" && /^(issuesize|totalissuesize|lotsize|marketlot|minbidquantity)$/i.test(k))
        out.push([k, String(v2)]);
      else kvPairs(v2, out);
    }
  }
  return out;
}

function extraFromDetail(d: unknown): Extra {
  const e: Extra = { issueRaw: [], issueCr: [], lot: [], minQty: 0 };
  for (const [t, v] of kvPairs(d)) {
    const tl = t.toLowerCase();
    if (/issue\s*size/.test(tl)) {
      if (/(crores?|\bcr\b|lakhs?|lacs?|\bmn\b|million)/i.test(v)) {
        const cr = parseCr(v);
        if (cr > 0) e.issueCr.push(cr);
      } else if (num(v) > 0) e.issueRaw.push(num(v));
    } else if (/(lot\s*size|market\s*lot)/.test(tl)) {
      if (num(v) > 0) e.lot.push(num(v));
    } else if (/minimum\s*(order|bid)/.test(tl) && /(quantity|qty)/.test(tl)) {
      if (num(v) > 0 && !e.minQty) e.minQty = num(v);
    } else if (/allot/.test(tl) && /date/.test(tl) && e.allotMs === undefined) {
      e.allotMs = parseDate(v);
    }
  }
  return e;
}

/**
 * Naam match: ya to row ka naam NSE naam par khatam hota hai, ya NSE naam row ke
 * naam se shuru hota hai ("Mehta Hitech" vs "Mehta Hitech Industries").
 */


/* ------------------------------ MAPPING ----------------------------- */

function build(
  raw: Raw,
  source: IpoFeed,
): { ipo: Ipo; listingMs: number | null; issueRaw: number; lotRaw: number } | null {
  const symbol = str(raw, ["symbol", "Symbol", "securityCode", "SecurityCode", "Security_Code", "scripCode", "ScripCode", "Scrip_Code", "scrip_code"]);
  const name = str(raw, ["companyName", "CompanyName", "Company_Name", "company_name", "company", "name", "Company Name", "SecurityName", "IssuerName", "Issuer_Name", "securityName", "Issuer", "IssueName", "Issue_Name", "ScripName"]);
  if (!symbol && !name) return null;

  const series = str(raw, ["series", "securityType", "Security Type", "SecurityType", "issueType"]);
  const categoryText = [
    series,
    str(raw, ["category", "issueCategory", "Issue_Category", "market", "segment", "board", "exchangeSegment", "issueTypeName", "IPOType", "SMEFlag", "isSME", "Type", "IssueType", "SecurityGroup", "MarketType"]),
  ].join(" ");
  const smeFlag = str(raw, ["isSME", "SMEFlag", "smeFlag"]).toLowerCase();
  const category = /\bsme\b|\bsm\b|emerge/i.test(categoryText) || ["true", "1", "yes"].includes(smeFlag)
    ? "SME"
    : "Mainboard";

  const open = parseDate(
    str(raw, ["issueStartDate", "issueStartDt", "startDate", "biddingStartDate", "bidStartDate", "openDate", "IssueStartDate", "Issue_Open_Date", "OpenDate", "IssueOpenDate", "OfferStartDate", "OpeningDate"]),
  );
  const close = parseDate(
    str(raw, ["issueEndDate", "issueEndDt", "endDate", "biddingEndDate", "bidEndDate", "closeDate", "IssueEndDate", "Issue_Close_Date", "CloseDate", "IssueCloseDate", "OfferEndDate", "ClosingDate"]),
  );
  const m: Manual = MANUAL[symbol] ?? {};

  const feedListingMs = parseDate(str(raw, ["listingDate", "dateOfListing", "ListingDate", "DateOfListing"]));
  // Past issues feed me dates missing hon to close + T+3 se sirf expected listing date banti hai.
  const closeShow =
    close ?? (feedListingMs !== null ? addBusinessDays(feedListingMs, -3) : null);
  const openShow =
    open ?? (close === null && closeShow !== null ? addBusinessDays(closeShow, -2) : null);
  const listingMs = feedListingMs ?? (closeShow !== null ? addBusinessDays(closeShow, 3) : null);

  const listingDate = m.listingDate ?? (listingMs !== null ? fmtDate(listingMs) : "TBA");
  const allotMs = parseDate(str(raw, ["allotmentDate", "dateOfAllotment", "allotmentDt"]));
  const allotmentDate =
    m.allotmentDate ??
    (allotMs !== null
      ? fmtDate(allotMs)
      : closeShow !== null
        ? fmtDate(addBusinessDays(closeShow, 1))
        : "TBA");

  const band = parsePriceBand(
    str(raw, ["issuePrice", "priceBand", "priceRange", "Price Band", "price", "IssuePrice", "Issue_Price", "PriceBand", "IssuePriceRange"]),
  );
  // Lot size / issue size yahan sirf kaccha (raw) rakhte hain; confirm hone par hi ipo me jaate hain
  const lotRaw = num(pick(raw, ["lotSize", "marketLot", "minBidQuantity", "MarketLot", "Market_Lot", "MinBidQuantity", "MinBidQty", "MarketLotSize"]));

  // Listing date is scheduled only; actual listing price/confirmation is checked separately.
  const today = todayIST();
  const feedStatus = str(raw, ["status", "Status", "issueStatus", "IssueStatus", "currentStatus"]);
  const status = classifyFeedStatus({ source, feedStatus, open, close, today });

  // NSE ka issueSize aksar SHARES ki ginti hota hai (rupees nahi) -- isliye yahan convert nahi karte.
  const issueRaw = num(pick(raw, ["issueSize", "totalIssueSize", "IssueSize", "TotalIssueSize", "IssueSizeAmount"]));

  const registrar = m.registrar ?? "Registrar";
  const regUrl =
    Object.entries(REGISTRARS).find(([k]) => registrar.toLowerCase().includes(k))?.[1] ??
    DEFAULT_ALLOTMENT_URL;

  const overall = num(pick(raw, ["noOfTime", "subscriptionTimes", "SubscriptionTimes", "OverallSubscription"]));

  const ipo: Ipo = {
    id: `${symbol || name}-${series || (source.startsWith("bse_") ? "BSE" : "EQ")}`,
    slug: slugify(name, symbol),
    name,
    category,
    status,
    exchange: source.startsWith("bse_") ? (category === "SME" ? "BSE SME" : "BSE") : category === "SME" ? "NSE Emerge" : "NSE",
    openDate: fmtDate(openShow),
    closeDate: fmtDate(closeShow),
    closeTs: closeShow ?? undefined,
    openTs: openShow ?? undefined,
    listingTs: listingMs ?? undefined,
    listingDate,
    allotmentDate,
    priceLow: band.low,
    priceHigh: band.high,
    lotSize: m.lotSize ?? 0,
    issueSizeCr: m.issueSizeCr ?? 0,
    issueSizeVerified: m.issueSizeCr ? true : undefined,
    lotSizeVerified: m.lotSize ? true : undefined,
    registrar,
    allotmentUrl: regUrl,
    retailSub: 0,
    sniiSub: 0,
    bniiSub: 0,
    overallSub: overall || undefined,
    listedAt: m.listedAt || undefined,
  };
  return { ipo, listingMs, issueRaw, lotRaw };
}

/* --------------------------- LISTING PRICE -------------------------- */

/**
 * Listing price = listing din ka opening price (NSE historical data).
 * Aaj hi list hua ho aur historical data abhi na ho to live quote ka open use hota hai.
 */
async function fetchListingCheck(
  symbol: string,
  category: "Mainboard" | "SME",
  listingMs: number,
  cookie: string,
): Promise<{ listed: boolean; price?: number }> {
  const series = category === "SME" ? "SM" : "EQ";
  const today = todayIST();
  try {
    const path =
      "/api/historical/cm/equity?symbol=" +
      encodeURIComponent(symbol) +
      "&series=" +
      encodeURIComponent(JSON.stringify([series])) +
      "&from=" +
      fmtDMY(listingMs) +
      "&to=" +
      fmtDMY(Math.min(today, listingMs + 7 * DAY));
    const rows = toArray(await nseGet(path, cookie));
    const history = rows
      .map((r) => ({
        t: parseDate(str(r, ["CH_TIMESTAMP", "mTIMESTAMP", "date", "Date"])) ?? 0,
        open: num(pick(r, ["CH_OPENING_PRICE", "openPrice", "open", "OpeningPrice"])),
      }))
      .filter((r) => r.t >= listingMs && r.t <= Math.min(today, listingMs + 7 * DAY))
      .sort((a, b) => a.t - b.t);
    if (history.length) {
      const firstPriced = history.find((row) => row.open > 0);
      return { listed: true, price: firstPriced?.open };
    }
  } catch {
    /* try current quote below */
  }

  // A quote confirms the symbol is trading even if historical opening data is unavailable.
  try {
    const q = (await nseGet(
      `/api/quote-equity?symbol=${encodeURIComponent(symbol)}`,
      cookie,
    )) as Raw;
    const open = num(q?.priceInfo?.open);
    const last = num(q?.priceInfo?.lastPrice ?? q?.priceInfo?.close);
    if (open > 0 || last > 0)
      return { listed: true, price: listingMs === today && open > 0 ? open : undefined };
  } catch {
    /* no exchange quote means no listing confirmation */
  }
  return { listed: false };
}

/* ------------------------------- MAIN ------------------------------- */

export async function getIpos(
  debug = false,
): Promise<{ ipos: Ipo[]; warnings: string[]; debug?: Record<string, unknown> }> {
  const warnings: string[] = [];
  const dbg: Record<string, unknown> = {};
  const cookie = await getCookie().catch((error) => {
    warnings.push(`NSE cookie bootstrap failed: ${error instanceof Error ? error.message : error}`);
    return ""; // keep the independent BSE discovery feed available
  });

  const settle = async (label: string, path: string) => {
    try {
      return toArray(await nseGet(path, cookie));
    } catch (e) {
      warnings.push(`${label}: ${(e as Error).message}`);
      return [];
    }
  };

  const t = todayIST();
  const pastPath =
    "/api/public-past-issues?from_date=" +
    fmtDMY(t - 45 * DAY) +
    "&to_date=" +
    fmtDMY(t) +
    "&security_type=all";
  const [current, upcoming, past, bseActive, bseUpcoming] = await Promise.all([
    settle("current", "/api/ipo-current-issue"),
    settle("upcoming", "/api/all-upcoming-issues?category=ipo"),
    settle("past", pastPath),
    bseGet("Active").then(toArray).catch((e) => { warnings.push(`BSE Active: ${(e as Error).message}`); return []; }),
    bseGet("Upcoming").then(toArray).catch((e) => { warnings.push(`BSE Upcoming: ${(e as Error).message}`); return []; }),
  ]);

  dbg.feedRows = { current: current.length, upcoming: upcoming.length, past: past.length, bseActive: bseActive.length, bseUpcoming: bseUpcoming.length };
  if (debug && upcoming[0]) dbg.upcomingSampleRow = upcoming[0];

  const map = new Map<string, Ipo>();
  const listingMsById = new Map<string, number>();
  const issueRawById = new Map<string, number>();
  const lotRawById = new Map<string, number>();
  const issueSourceById = new Map<string, string>();
  const lotSourceById = new Map<string, string>();
  for (const [rows, src] of [
    [past, "past"],
    [upcoming, "upcoming"],
    [current, "current"],
    [bseActive, "bse_active"],
    [bseUpcoming, "bse_upcoming"],
  ] as const) {
    for (const r of rows) {
      const b = build(r, src);
      if (b) {
        const existing = map.get(b.ipo.id);
        map.set(b.ipo.id, existing ? {
          ...existing,
          ...b.ipo,
          issueSizeCr: b.ipo.issueSizeCr || existing.issueSizeCr,
          lotSize: b.ipo.lotSize || existing.lotSize,
        } : b.ipo); // later NSE/current sources win
        if (b.issueRaw > 0 || !issueRawById.has(b.ipo.id)) {
          issueRawById.set(b.ipo.id, b.issueRaw || issueRawById.get(b.ipo.id) || 0);
          if (b.issueRaw > 0) issueSourceById.set(b.ipo.id, src.startsWith("bse_") ? "bse" : "nse");
        }
        if (b.lotRaw > 0 || !lotRawById.has(b.ipo.id)) {
          lotRawById.set(b.ipo.id, b.lotRaw || lotRawById.get(b.ipo.id) || 0);
          if (b.lotRaw > 0) lotSourceById.set(b.ipo.id, src.startsWith("bse_") ? "bse" : "nse");
        }
        if (b.listingMs !== null) listingMsById.set(b.ipo.id, b.listingMs);
      }
    }
  }
  // Different exchanges may use different codes for the same issuer. Merge exact normalized names.
  const byName = new Map<string, Ipo>();
  for (const ipo of map.values()) {
    const key = nameKey(ipo.name);
    const previous = byName.get(key);
    if (!previous) byName.set(key, ipo);
    else {
      const primary = previous.exchange.startsWith("NSE") ? previous : ipo.exchange.startsWith("NSE") ? ipo : previous;
      const secondary = primary === previous ? ipo : previous;
      byName.set(key, {
        ...secondary,
        ...primary,
        issueSizeCr: primary.issueSizeCr || secondary.issueSizeCr,
        lotSize: primary.lotSize || secondary.lotSize,
        priceLow: primary.priceLow || secondary.priceLow,
        priceHigh: primary.priceHigh || secondary.priceHigh,
        openTs: primary.openTs ?? secondary.openTs,
        closeTs: primary.closeTs ?? secondary.closeTs,
        listingTs: primary.listingTs ?? secondary.listingTs,
      });
      if (!issueRawById.get(primary.id) && issueRawById.get(secondary.id)) {
        issueRawById.set(primary.id, issueRawById.get(secondary.id)!);
        issueSourceById.set(primary.id, issueSourceById.get(secondary.id) ?? "nse");
      }
      if (!lotRawById.get(primary.id) && lotRawById.get(secondary.id)) {
        lotRawById.set(primary.id, lotRawById.get(secondary.id)!);
        lotSourceById.set(primary.id, lotSourceById.get(secondary.id) ?? "nse");
      }
      if (!listingMsById.has(primary.id) && listingMsById.has(secondary.id))
        listingMsById.set(primary.id, listingMsById.get(secondary.id)!);
    }
  }
  map.clear();
  for (const ipo of byName.values()) map.set(ipo.id, ipo);
  const symOf = (ipo: Ipo) => ipo.id.replace(/-[^-]*$/, "");

  // A scheduled listing date alone does not establish that trading began. Confirm on the exchange feed.
  await mapConcurrent([...map.values()].filter((ipo) => ipo.status === "Closed" && (listingMsById.get(ipo.id) ?? 0) <= t && ipo.listingDate !== "TBA"), 4, async (ipo) => {
    const lm = listingMsById.get(ipo.id);
    if (!lm) return;
    const result = await fetchListingCheck(symOf(ipo), ipo.category, lm, cookie);
    if (result.listed) {
      ipo.status = "Listed";
      ipo.listedAt = result.price;
    }
  });

  // NSE ipo-detail: subscription (Live/Closed) + issue size / lot size ke candidates
  const manualSet = (ipo: Ipo) => !!MANUAL[symOf(ipo)];
  const detailRaw = new Map<string, Extra>();
  const statusPriority: Record<Status, number> = { Live: 0, Closed: 1, Listed: 2, Upcoming: 3 };
  const detailTargets = [...map.values()]
    .sort((a, b) =>
      statusPriority[a.status] - statusPriority[b.status] ||
      (a.status === "Listed" ? (b.listingTs ?? 0) - (a.listingTs ?? 0) : (b.closeTs ?? 0) - (a.closeTs ?? 0)),
    )
    .slice(0, 50);
  await mapConcurrent(detailTargets, 6, async (ipo) => {
      const symbol = symOf(ipo);
      const series = ipo.id.split("-").pop();
      try {
        const d = await nseGet(
          `/api/ipo-detail?symbol=${encodeURIComponent(symbol)}&series=${series}`,
          cookie,
        );
        if (ipo.status === "Live" || ipo.status === "Closed" || ipo.status === "Listed") {
          const s = subscriptionFromDetail(d);
          const keepOverall = ipo.overallSub;
          if (Object.values(s.subscriptionKnown).some(Boolean)) Object.assign(ipo, s);
          if (!s.overallSub) ipo.overallSub = keepOverall;
        }
        const e = extraFromDetail(d);
        detailRaw.set(ipo.id, e);
        if (!MANUAL[symbol]?.allotmentDate && e.allotMs) ipo.allotmentDate = fmtDate(e.allotMs);
      } catch {
        /* subscription / extra info nahi mila */
      }
  });

  // CROSS-CHECK: issue size + lot size tabhi set hote hain jab 2+ alag sources agree karein.
  // NSE + ipowatch + chittorgarh + ipocentral. Confirm na ho to 0 rehta hai (UI me blank "—")
  // aur agli refresh par dobara try hota hai, isliye data aate hi khud bhar jata hai.
  const xcheck = [...map.values()]
    .filter((i) => !manualSet(i) || !MANUAL[symOf(i)]?.issueSizeCr || !MANUAL[symOf(i)]?.lotSize)
    .sort((a, b) =>
      statusPriority[a.status] - statusPriority[b.status] ||
      (a.status === "Listed" ? (b.listingTs ?? 0) - (a.listingTs ?? 0) : (b.closeTs ?? 0) - (a.closeTs ?? 0)),
    )
    .slice(0, 30);
  const xDbg: Record<string, unknown> = {};
  await mapConcurrent(xcheck, 4, async (ipo) => {
      const man = MANUAL[symOf(ipo)] ?? {};
      const ext = await fetchAllSources(ipo.name);
      const det = detailRaw.get(ipo.id);

      if (!man.issueSizeCr) {
        const cands: Candidate[] = [
          ...nseIssueCandidates([issueRawById.get(ipo.id) ?? 0], ipo.priceHigh).map((candidate) => ({
            ...candidate,
            src: issueSourceById.get(ipo.id) ?? "nse",
          })),
          ...nseIssueCandidates(det?.issueRaw ?? [], ipo.priceHigh),
          ...(det?.issueCr ?? []).map((v) => ({ src: "nse", value: v })),
          ...ext.map((x) => ({ src: x.src, value: x.issueSizeCr })),
        ];
        const r = consensus(cands, {
          minSources: ISSUE_SIZE_MIN_SOURCES,
          tolerance: ISSUE_SIZE_TOLERANCE,
          preferSrc: "nse",
        });
        ipo.issueSizeCr = r.confirmed ? Math.round(r.value * 100) / 100 : 0;
        ipo.issueSizeVerified = r.confirmed;
        ipo.issueSizeSources = r.confirmed ? r.sources : undefined;
        if (debug) xDbg[ipo.name + " [issueSize]"] = { cands, result: r };
      }

      if (!man.lotSize) {
        const rawLot = lotRawById.get(ipo.id) ?? 0;
        const nseLots = [...(det?.lot ?? [])];
        if (ipo.category === "Mainboard" && det?.minQty) nseLots.push(det.minQty);
        const cands: Candidate[] = [
          ...(rawLot > 0 ? [{ src: lotSourceById.get(ipo.id) ?? "nse", value: rawLot }] : []),
          ...nseLots.filter((v) => v > 0).map((v) => ({ src: "nse", value: v })),
          ...ext.map((x) => ({ src: x.src, value: x.lotSize })),
        ];
        const r = consensus(cands, { minSources: LOT_SIZE_MIN_SOURCES, tolerance: 0, preferSrc: "nse" });
        ipo.lotSize = r.confirmed ? r.value : 0;
        ipo.lotSizeVerified = r.confirmed;
        ipo.lotSizeSources = r.confirmed ? r.sources : undefined;
        if (debug) xDbg[ipo.name + " [lotSize]"] = { cands, result: r };
      }
      if (debug) xDbg[ipo.name + " [external]"] = ext;
  });
  if (debug) dbg.crossCheck = xDbg;

  // Slug unique rakho (do IPO ka naam milta-julta ho to symbol jod do)
  const usedSlugs = new Set<string>();
  for (const ipo of map.values()) {
    if (usedSlugs.has(ipo.slug)) ipo.slug = `${ipo.slug}-${symOf(ipo).toLowerCase().replace(/[^a-z0-9]+/g, "")}`;
    usedSlugs.add(ipo.slug);
  }

  // Reserved applications = retail shares reserved / lot size
  for (const ipo of map.values()) {
    if (
      !ipo.retailAppsReserved &&
      ipo.retailAppsApplied &&
      ipo.retailSharesOffered &&
      ipo.lotSize > 0
    )
      ipo.retailAppsReserved = Math.floor(ipo.retailSharesOffered / ipo.lotSize);
  }

  // Listed IPO ka listing price: ipowatch se nahi mila to NSE historical/quote se
  await Promise.all(
    [...map.values()]
      .filter((i) => i.status === "Listed" && !i.listedAt)
      .map(async (ipo) => {
        const lm = listingMsById.get(ipo.id);
        if (!lm) return;
        const result = await fetchListingCheck(symOf(ipo), ipo.category, lm, cookie);
        ipo.listedAt = result.price;
      }),
  );

  const order: Record<Status, number> = { Live: 0, Upcoming: 1, Closed: 2, Listed: 3 };
  const BIG = Number.MAX_SAFE_INTEGER;
  const ipos = [...map.values()]
    // Price band missing hone par bhi live/upcoming/closed/listed rows retain karo.
    .filter((i) => i.name)
    .sort((a, b) => {
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      if (a.status === "Live") return (a.closeTs ?? BIG) - (b.closeTs ?? BIG); // jo pehle band hoga
      if (a.status === "Upcoming") return (a.openTs ?? BIG) - (b.openTs ?? BIG); // jo pehle khulega
      if (a.status === "Listed") return (b.listingTs ?? 0) - (a.listingTs ?? 0); // naya listing upar
      return 0;
    });

  return { ipos, warnings, debug: debug ? dbg : undefined };
    }  

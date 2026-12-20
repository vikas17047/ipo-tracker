import manual from "@/data/manual.json";
import {
  ISSUE_SIZE_MIN_SOURCES,
  ISSUE_SIZE_TOLERANCE,
  LOT_SIZE_MIN_SOURCES,
} from "./config";
import { consensus, nseIssueCandidates, type Candidate } from "./consensus";
import { fetchAllSources } from "./sources";
import { fetchExtIpos, type ExtIpo } from "./ext-list";
import { effectiveStatus } from "./format";
import { slugify } from "./slug";
import type { BreakupRow, Ipo, Status } from "./types";
import {
  htmlToText,
  keyMatches,
  nameKey,
  num,
  parseCr,
  pick,
  str,
  type Raw,
} from "./text";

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
  gmp?: number; // ab use nahi hota (GMP hata diya gaya)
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
      if (
        x &&
        typeof x === "object" &&
        "category" in x &&
        ("noOfTime" in x || "noOfSharesOffered" in x || "noOfsharesBid" in x || "noOfSharesBid" in x)
      )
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
    nii = 0,
    qib = 0,
    overall = 0;
  let retailSharesOffered = 0,
    retailSharesBid = 0,
    retailAppsApplied = 0,
    retailAppsReserved = 0;
  const rows: Record<string, BreakupRow> = {};

  for (const row of findBidRows(detail)) {
    const cat = String(row.category ?? "").toLowerCase();
    const offered = num(row.noOfSharesOffered);
    const bid = num(pick(row, ["noOfsharesBid", "noOfSharesBid"]));
    const times =
      num(row.noOfTime) || (offered > 0 && bid > 0 ? Math.round((bid / offered) * 100) / 100 : 0);
    const put = (label: string) => {
      if (!rows[label]) rows[label] = { label, offered, bid, times };
    };

    if (/^(total|overall|grand total)/.test(cat.trim()) || cat.includes("total subscription")) {
      if (times) overall = times;
      put("Total");
    } else if (cat.includes("retail") || /\brii\b/.test(cat)) {
      retail = times;
      retailSharesOffered = offered;
      retailSharesBid = bid;
      // Kuch NSE responses me application count bhi hota hai; ho to use karte hain.
      retailAppsApplied = num(
        pick(row, ["noOfApplications", "totalApplications", "applications", "noOfApplication"]),
      );
      retailAppsReserved = num(pick(row, ["reservedApplications", "noOfApplicationsReserved"]));
      put("Retail");
    } else if (cat.includes("qualified") || /\bqibs?\b/.test(cat)) {
      qib = times;
      put("QIB");
    } else if (/non[\s-]*institution|\bnii\b|\bnib\b|\bhni\b|\bsnii\b|\bbnii\b/.test(cat)) {
      const has10 = /10\s*(lakh|lac|l\b)/.test(cat);
      const isBig =
        /\bbnii\b|\bbig\b/.test(cat) ||
        (has10 && /(above|more than|over|exceed|>)/.test(cat) && !/(up\s*to|upto|below|less than)/.test(cat));
      const isSmall =
        /\bsnii\b|small/.test(cat) ||
        (has10 && /(up\s*to|upto|below|less than|2\s*(lakh|lac)|2\s*to|2-|between)/.test(cat));
      if (isBig) {
        bnii = times;
        put("bNII");
      } else if (isSmall) {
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
    sniiSub: snii || nii,
    bniiSub: bnii || nii,
    qibSub: qib || undefined,
    breakup: breakup.length ? breakup : undefined,
    retailSharesOffered: retailSharesOffered || undefined,
    retailSharesBid: retailSharesBid || undefined,
    retailAppsApplied: retailAppsApplied || undefined,
    retailAppsReserved: retailAppsReserved || undefined,
  };
}


/* ------------------------- LISTED PRICE (ipowatch) ------------------------- */
/**
 * GMP ab site par nahi dikhta (SEBI ne GMP data band kiya). Ipowatch ka page ab sirf
 * "Listed IPO Performance" table (issue price / listing price) ke liye padhte hain.
 */
const LISTED_URL = "https://ipowatch.in/ipo-grey-market-premium-latest-ipo-gmp/";

type ListedRow = { key: string; listPrice: number; issuePrice: number };

/** "Listed IPO Performance" table: Company | List Date | Issue Price | List Price | Gain | Returns */
function parseListed(text: string): ListedRow[] {
  const rows: ListedRow[] = [];
  const seen = new Set<string>();
  const re =
    /(\d{1,2}\s[A-Za-z]{3}\s\d{4})\s*\u20B9\s*([\d,]+(?:\.\d+)?)\s*\u20B9\s*([\d,]+(?:\.\d+)?)\s*[+\-\u2212\u2013]?\s*\u20B9\s*[\d,]+(?:\.\d+)?\s*[+\-\u2212\u2013]?\s*[\d.]+\s*%/g;
  let prevEnd = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const key = nameKey(text.slice(prevEnd, m.index).slice(-100));
    prevEnd = re.lastIndex;
    const issuePrice = num(m[2]);
    const listPrice = num(m[3]);
    if (!key || listPrice <= 0 || seen.has(key.slice(-40))) continue;
    seen.add(key.slice(-40));
    rows.push({ key, listPrice, issuePrice });
  }
  return rows;
}

async function fetchListed(): Promise<ListedRow[]> {
  const r = await fetch(LISTED_URL, {
    headers: { ...HEADERS, Accept: "text/html,application/xhtml+xml" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return parseListed(htmlToText(await r.text()));
}

function matchKey<T extends { key: string }>(rows: T[], name: string): T | undefined {
  const core = nameKey(name);
  return rows.find((r) => keyMatches(r.key, core));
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


/** NSE ka issueSize aksar SHARES ki ginti hota hai. Cross-check na ho paye to ye andaza lagate hain (~ ke saath dikhta hai). */
function nseIssueGuess(raws: number[], crTexts: number[], priceHigh: number): number {
  for (const cr of crTexts) if (cr > 0) return Math.round(cr * 100) / 100;
  for (const raw of raws) {
    if (!(raw > 0)) continue;
    if (raw >= 1e5 && priceHigh > 0) {
      const cr = (raw * priceHigh) / 1e7;
      if (cr >= 2 && cr <= 60000) return Math.round(cr * 100) / 100;
    }
    if (raw < 1e5 && raw >= 2) return raw; // pehle se crore me
  }
  return 0;
}

/* ------------------------------ MAPPING ----------------------------- */

function build(
  raw: Raw,
  source: "current" | "upcoming" | "past",
  forceCat?: "Mainboard" | "SME",
): { ipo: Ipo; listingMs: number | null; issueRaw: number; lotRaw: number } | null {
  const symbol = str(raw, ["symbol", "Symbol"]);
  const name = str(raw, ["companyName", "company", "name", "Company Name"]);
  if (!symbol && !name) return null;

  const series = str(raw, ["series", "securityType", "Security Type"]);
  const category: "Mainboard" | "SME" = forceCat ?? (/sme|^sm$/i.test(series) ? "SME" : "Mainboard");

  const open = parseDate(
    str(raw, ["issueStartDate", "issueStartDt", "startDate", "biddingStartDate", "bidStartDate", "openDate"]),
  );
  const close = parseDate(
    str(raw, ["issueEndDate", "issueEndDt", "endDate", "biddingEndDate", "bidEndDate", "closeDate"]),
  );
  const m: Manual = MANUAL[symbol] ?? {};

  const listingMs = parseDate(str(raw, ["listingDate", "dateOfListing"]));
  // Past issues feed me open/close nahi hote: listing se T+3 peeche ginke estimate karte hain
  const closeShow =
    close ?? (listingMs !== null ? addBusinessDays(listingMs, -3) : null);
  const openShow =
    open ?? (close === null && closeShow !== null ? addBusinessDays(closeShow, -2) : null);

  // Feed ke paas listing date na ho to T+3 (close ke 3 working days baad) estimate karte hain
  const listingDate =
    m.listingDate ??
    (listingMs !== null
      ? fmtDate(listingMs)
      : closeShow !== null
        ? fmtDate(addBusinessDays(closeShow, 3))
        : "TBA");
  const allotMs = parseDate(str(raw, ["allotmentDate", "dateOfAllotment", "allotmentDt"]));
  const allotmentDate =
    m.allotmentDate ??
    (allotMs !== null
      ? fmtDate(allotMs)
      : closeShow !== null
        ? fmtDate(addBusinessDays(closeShow, 1))
        : "TBA");

  const band = parsePriceBand(
    str(raw, ["issuePrice", "priceBand", "priceRange", "Price Band", "price"]),
  );
  // Lot size / issue size yahan sirf kaccha (raw) rakhte hain; confirm hone par hi ipo me jaate hain
  const lotRaw = num(pick(raw, ["lotSize", "marketLot", "minBidQuantity"]));

  // Status is computed from dates (IST), not trusted from the feed
  const today = todayIST();
  let status: Status;
  if (open !== null && today < open) status = "Upcoming";
  else if (source === "upcoming" && open === null && (close === null || today <= close))
    status = "Upcoming";
  else if (close !== null && today <= close && open !== null) status = "Live";
  else if (listingMs !== null) {
    // Listing date pata hai: us din tak Closed, uske baad Listed
    status = today >= listingMs ? "Listed" : "Closed";
  } else if (source === "past") {
    // Listing date nahi mili: close ke 3 working day baad (estimate) tak Closed rakho
    const estListing = closeShow !== null ? addBusinessDays(closeShow, 3) : null;
    status = estListing !== null && today <= estListing ? "Closed" : "Listed";
  } else status = "Closed";

  // NSE ka issueSize aksar SHARES ki ginti hota hai (rupees nahi) -- isliye yahan convert nahi karte.
  const issueRaw = num(pick(raw, ["issueSize", "totalIssueSize"]));

  const registrar = m.registrar ?? "Registrar";
  const regUrl =
    Object.entries(REGISTRARS).find(([k]) => registrar.toLowerCase().includes(k))?.[1] ??
    DEFAULT_ALLOTMENT_URL;

  const overall = num(pick(raw, ["noOfTime", "subscriptionTimes"]));

  const ipo: Ipo = {
    id: `${symbol || name}-${series || "EQ"}`,
    slug: slugify(name, symbol),
    name,
    category,
    status,
    exchange: category === "SME" ? "NSE Emerge" : "NSE",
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
    gmp: 0,
    registrar,
    allotmentUrl: regUrl,
    // overall figure is a fallback; detailed numbers are filled in later for open IPOs
    retailSub: overall,
    sniiSub: overall,
    bniiSub: overall,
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
async function fetchListingPrice(
  symbol: string,
  category: "Mainboard" | "SME",
  listingMs: number,
  cookie: string,
): Promise<number | undefined> {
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
    const sorted = rows
      .map((r) => ({
        t: parseDate(str(r, ["CH_TIMESTAMP", "mTIMESTAMP", "date"])) ?? 0,
        open: num(pick(r, ["CH_OPENING_PRICE", "openPrice", "open"])),
      }))
      .filter((r) => r.open > 0)
      .sort((a, b) => a.t - b.t);
    if (sorted.length) return sorted[0].open;
  } catch {
    /* try quote below */
  }
  if (listingMs === today) {
    try {
      const q = (await nseGet(
        `/api/quote-equity?symbol=${encodeURIComponent(symbol)}`,
        cookie,
      )) as Raw;
      const open = num(q?.priceInfo?.open);
      if (open > 0) return open;
    } catch {
      /* no listing price yet */
    }
  }
  return undefined;
}

/* ------------------------------- MAIN ------------------------------- */

/** Sirf external list me mile IPO (NSE feed me nahi) ko Ipo bana deta hai; status dates se */
function ipoFromExt(r: ExtIpo, today: number): Ipo {
  const open = r.openMs ?? addBusinessDays(r.closeMs, -2);
  const estListing = addBusinessDays(r.closeMs, 3);
  const listingMs = r.listingMs ?? estListing;
  let status: Status;
  if (today < open) status = "Upcoming";
  else if (today <= r.closeMs) status = "Live";
  else if (r.listingMs !== null) status = today >= r.listingMs ? "Listed" : "Closed";
  else status = today <= estListing ? "Closed" : "Listed";

  const exLow = r.exchange.toLowerCase();
  const exchange =
    r.category === "SME"
      ? /bse/.test(exLow)
        ? "BSE SME"
        : "NSE Emerge"
      : /bse/.test(exLow) && !/nse/.test(exLow)
        ? "BSE"
        : "NSE";
  const slug = slugify(r.name);
  return {
    id: `ext-${slug}`,
    slug,
    name: r.name,
    category: r.category,
    status,
    exchange,
    openDate: fmtDate(open),
    closeDate: fmtDate(r.closeMs),
    listingDate: fmtDate(listingMs),
    allotmentDate: fmtDate(addBusinessDays(r.closeMs, 1)),
    openTs: open,
    closeTs: r.closeMs,
    listingTs: r.listingMs ?? undef
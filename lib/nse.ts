import manual from "@/data/manual.json";
import type { BreakupRow, Ipo, Status } from "./types";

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
  allotmentDate?: string;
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

    if (/^(total|overall)/.test(cat.trim()) || cat.includes("total subscription")) {
      if (times) overall = times;
      put("Total");
    } else if (cat.includes("retail")) {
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
    } else if (cat.includes("non") && cat.includes("institution")) {
      if (/above|more than|bnii|big/.test(cat)) {
        bnii = times;
        put("bNII");
      } else if (/small|snii|up to|upto|2\s*lakh/.test(cat)) {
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


/* ------------------------------- GMP -------------------------------- */
/**
 * GMP (grey market premium) NSE ka data nahi hai. Yahan IPO Watch (ipowatch.in)
 * ke public GMP page se fetch karte hain. Page ka HTML text me convert karke
 * har IPO card ka "GMP ₹xx ... Price Band ₹yy" pattern padhte hain.
 * data/manual.json me GMP diya ho to wo hamesha upar rehta hai.
 */
const GMP_URL = "https://ipowatch.in/ipo-grey-market-premium-latest-ipo-gmp/";

type GmpRow = { key: string; gmp: number; priceHigh: number };

function decodeEntities(t: string): string {
  return t
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&rupee;/g, "\u20B9")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function htmlToText(html: string): string {
  const noScripts = html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ");
  return decodeEntities(noScripts.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function nameKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(limited|ltd|pvt|private|public|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseGmp(text: string): GmpRow[] {
  const rows: GmpRow[] = [];
  const seen = new Set<string>();
  const re =
    /(\d{1,2}\s[A-Za-z]{3})\s*[-\u2013]\s*(\d{1,2}\s[A-Za-z]{3})\s*(?:Mainboard|Mainline|NSE\s?Emerge|BSE\s?SME|SME)\s*(?:Open|Closed|Upcoming|Listed)?\s*GMP\s*([+\-\u2212\u2013]?)\s*\u20B9\s*([+\-\u2212\u2013]?)\s*([\d,]+(?:\.\d+)?)\s*[\u2191\u2193\u2192]?\s*Price\s*Band\s*\u20B9\s*([\d,]+(?:\.\d+)?)/gi;
  const updated = /Last\s*Updated\s*\d{1,2}\s+[A-Za-z]{3}\s+\d{4}/gi;

  let prevEnd = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const before = text.slice(prevEnd, m.index);
    const key = nameKey(before.slice(-120));
    const neg = /[-\u2212\u2013]/.test(m[3] + m[4]);
    const gmpAbs = num(m[5]);
    const gmp = neg ? -gmpAbs : gmpAbs;
    const priceHigh = num(m[6]);

    // is card ke "Last Updated ..." ke baad se agla card shuru hota hai
    updated.lastIndex = re.lastIndex;
    const u = updated.exec(text);
    prevEnd = u ? u.index + u[0].length : re.lastIndex;

    const dedupe = key.slice(-40) + "|" + priceHigh;
    if (!key || seen.has(dedupe)) continue;
    seen.add(dedupe);
    rows.push({ key, gmp, priceHigh });
  }
  return rows;
}

type ListedRow = { key: string; listPrice: number; issuePrice: number };
type LinkRow = { key: string; url: string };
type GmpData = { gmp: GmpRow[]; listed: ListedRow[]; links: LinkRow[] };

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

/** IPO details page links: /xyz-ipo-details/ ya /ipo/xyz-ipo-details/ */
function parseLinks(html: string): LinkRow[] {
  const out: LinkRow[] = [];
  const seen = new Set<string>();
  const re =
    /href=["'](?:https?:\/\/(?:www\.)?ipowatch\.in)?\/((?:ipo\/)?[a-z0-9-]+?-ipo-details)\/?["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const path = m[1];
    const slug = path.replace(/^ipo\//, "").replace(/-ipo-details$/, "");
    const key = nameKey(slug.replace(/-/g, " "));
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, url: `https://ipowatch.in/${path}/` });
  }
  return out;
}

async function fetchGmp(): Promise<GmpData> {
  const r = await fetch(GMP_URL, {
    headers: { ...HEADERS, Accept: "text/html,application/xhtml+xml" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const html = await r.text();
  const text = htmlToText(html);
  return { gmp: parseGmp(text), listed: parseListed(text), links: parseLinks(html) };
}

function matchKey<T extends { key: string }>(rows: T[], name: string): T | undefined {
  const core = nameKey(name);
  return rows.find((r) => keyMatches(r.key, core));
}

/* ------------------ issue size / lot size / allotment ------------------ */

function parseCr(v: string): number {
  const m = v
    .replace(/,/g, "")
    .match(/(\d+(?:\.\d+)?)\s*(crores?|cr|lakhs?|lacs?|mn|million)?/i);
  if (!m) return 0;
  const n = parseFloat(m[1]);
  const u = (m[2] ?? "").toLowerCase();
  let cr = n;
  if (u.startsWith("lakh") || u.startsWith("lac")) cr = n / 100;
  else if (u === "mn" || u === "million") cr = n / 10;
  else if (!u && n > 1e6) cr = n / 1e7; // rupees
  return Math.round(cr * 100) / 100;
}

type Extra = { issueSizeCr?: number; lotSize?: number; minQty?: number; allotMs?: number | null };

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
  const e: Extra = {};
  for (const [t, v] of kvPairs(d)) {
    const tl = t.toLowerCase();
    if (/issue\s*size/.test(tl) && !e.issueSizeCr) {
      const cr = parseCr(v);
      if (cr > 0) e.issueSizeCr = cr;
    } else if (/(lot\s*size|market\s*lot)/.test(tl) && !e.lotSize) {
      const n = num(v);
      if (n > 0) e.lotSize = n;
    } else if (/minimum\s*(order|bid)/.test(tl) && /(quantity|qty)/.test(tl) && !e.minQty) {
      const n = num(v);
      if (n > 0) e.minQty = n;
    } else if (/allot/.test(tl) && /date/.test(tl) && e.allotMs === undefined) {
      e.allotMs = parseDate(v);
    }
  }
  return e;
}

/** ipowatch IPO details page ka text: label ke bagal ka value */
function extraFromText(text: string): Extra {
  const e: Extra = {};
  const iss = text.match(
    /Issue\s*Size\s*[:\-]?\s*(?:\u20B9|Rs\.?)?\s*([\d,]+(?:\.\d+)?)\s*(?:Cr|Crore|Crores)\b/i,
  );
  if (iss) e.issueSizeCr = Math.round(num(iss[1]) * 100) / 100;
  const lot = text.match(/(?:Market\s*)?Lot\s*Size\s*[:\-]?\s*([\d,]+)/i);
  if (lot && num(lot[1]) > 0) e.lotSize = num(lot[1]);
  const al = text.match(
    /Allotment(?:\s*Date)?\s*[:\-]?\s*(\d{1,2})[\s\-]+([A-Za-z]{3})[a-z]*[\s\-,']*(\d{2,4})?/i,
  );
  if (al) {
    const yr = al[3] ? (al[3].length === 2 ? 2000 + +al[3] : +al[3]) : new Date().getUTCFullYear();
    e.allotMs = parseDate(`${al[1]} ${al[2]} ${yr}`);
  }
  return e;
}

async function fetchIpoWatchExtra(url: string): Promise<Extra> {
  const r = await fetch(url, {
    headers: { ...HEADERS, Accept: "text/html,application/xhtml+xml" },
    next: { revalidate: 6 * 3600 },
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return extraFromText(htmlToText(await r.text()));
}

/**
 * Naam match: ya to row ka naam NSE naam par khatam hota hai, ya NSE naam row ke
 * naam se shuru hota hai ("Mehta Hitech" vs "Mehta Hitech Industries").
 */
function keyMatches(rowKey: string, core: string): boolean {
  if (!core) return false;
  if (rowKey === core || rowKey.endsWith(" " + core)) return true;
  const words = rowKey.split(" ");
  for (const n of [3, 2]) {
    if (words.length < n) continue;
    const tail = words.slice(-n).join(" ");
    if (core === tail || core.startsWith(tail + " ")) return true;
  }
  return false;
}

function findGmp(rows: GmpRow[], name: string, priceHigh: number): GmpRow | undefined {
  const core = nameKey(name);
  const hits = rows.filter((g) => keyMatches(g.key, core));
  return hits.find((g) => g.priceHigh === priceHigh) ?? hits[0];
}

/* ------------------------------ MAPPING ----------------------------- */

function build(
  raw: Raw,
  source: "current" | "upcoming" | "past",
): { ipo: Ipo; listingMs: number | null } | null {
  const symbol = str(raw, ["symbol", "Symbol"]);
  const name = str(raw, ["companyName", "company", "name", "Company Name"]);
  if (!symbol && !name) return null;

  const series = str(raw, ["series", "securityType", "Security Type"]);
  const category = /sme|^sm$/i.test(series) ? "SME" : "Mainboard";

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
  const lotSize = m.lotSize ?? num(pick(raw, ["lotSize", "marketLot", "minBidQuantity"]));

  // Status is computed from dates (IST), not trusted from the feed
  const today = todayIST();
  let status: Status;
  if (open !== null && today < open) status = "Upcoming";
  else if (source === "upcoming" && open === null && (close === null || today <= close))
    status = "Upcoming";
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

  const ipo: Ipo = {
    id: `${symbol || name}-${series || "EQ"}`,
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
    lotSize,
    issueSizeCr,
    gmp: m.gmp ?? 0,
    registrar,
    allotmentUrl: regUrl,
    // overall figure is a fallback; detailed numbers are filled in later for open IPOs
    retailSub: overall,
    sniiSub: overall,
    bniiSub: overall,
    overallSub: overall || undefined,
    listedAt: m.listedAt || undefined,
  };
  return { ipo, listingMs };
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

export async function getIpos(
  debug = false,
): Promise<{ ipos: Ipo[]; warnings: string[]; debug?: Record<string, unknown> }> {
  const warnings: string[] = [];
  const dbg: Record<string, unknown> = {};
  const emptyGmp: GmpData = { gmp: [], listed: [], links: [] };
  const gmpPromise = fetchGmp().catch((e) => {
    warnings.push(`GMP: ${(e as Error).message}`);
    return emptyGmp;
  });
  const cookie = await getCookie();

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
  const [current, upcoming, past] = await Promise.all([
    settle("current", "/api/ipo-current-issue"),
    settle("upcoming", "/api/all-upcoming-issues?category=ipo"),
    settle("past", pastPath),
  ]);

  dbg.feedRows = { current: current.length, upcoming: upcoming.length, past: past.length };
  if (debug && upcoming[0]) dbg.upcomingSampleRow = upcoming[0];

  const map = new Map<string, Ipo>();
  const listingMsById = new Map<string, number>();
  for (const [rows, src] of [
    [past, "past"],
    [upcoming, "upcoming"],
    [current, "current"],
  ] as const) {
    for (const r of rows) {
      const b = build(r, src);
      if (b) {
        map.set(b.ipo.id, b.ipo); // later sources (current) win
        if (b.listingMs !== null) listingMsById.set(b.ipo.id, b.listingMs);
      }
    }
  }
  const symOf = (ipo: Ipo) => ipo.id.replace(/-[^-]*$/, "");

  // GMP + listed-performance + detail links: ipowatch se (manual.json upar rehta hai)
  const gd = await gmpPromise;
  if (gd.gmp.length === 0 && !warnings.some((w) => w.startsWith("GMP:")))
    warnings.push("GMP: ipowatch page se koi GMP parse nahi hua");
  dbg.ipowatch = { gmp: gd.gmp.length, listed: gd.listed.length, links: gd.links.length };
  for (const ipo of map.values()) {
    if (ipo.status === "Listed") {
      if (!ipo.listedAt) {
        const lr = matchKey(gd.listed, ipo.name);
        if (lr) ipo.listedAt = lr.listPrice;
      }
      continue;
    }
    if (MANUAL[symOf(ipo)]?.gmp !== undefined) continue;
    const hit = findGmp(gd.gmp, ipo.name, ipo.priceHigh);
    if (hit) {
      ipo.gmp = hit.gmp;
      ipo.gmpKnown = true;
    }
  }

  // NSE ipo-detail: subscription (Live/Closed) + issue size / lot size (sabke liye)
  const detailTargets = [...map.values()].filter(
    (i) =>
      i.status !== "Listed" || !i.issueSizeCr || (i.status === "Listed" && !i.lotSize),
  );
  const slice = detailTargets
    .sort((a, b) => Number(a.status === "Listed") - Number(b.status === "Listed"))
    .slice(0, 30);
  const extraDbg: Record<string, unknown> = {};
  await Promise.all(
    slice.map(async (ipo) => {
      const symbol = symOf(ipo);
      const series = ipo.id.split("-").pop();
      try {
        const d = await nseGet(
          `/api/ipo-detail?symbol=${encodeURIComponent(symbol)}&series=${series}`,
          cookie,
        );
        if (ipo.status === "Live" || ipo.status === "Closed") {
          const s = subscriptionFromDetail(d);
          if (s.retailSub || s.sniiSub || s.bniiSub || s.qibSub) {
            const keepOverall = ipo.overallSub;
            Object.assign(ipo, s);
            if (!s.overallSub) ipo.overallSub = keepOverall;
          }
        }
        const e = extraFromDetail(d);
        if (!ipo.issueSizeCr && e.issueSizeCr) ipo.issueSizeCr = e.issueSizeCr;
        if (!ipo.lotSize) {
          if (e.lotSize) ipo.lotSize = e.lotSize;
          else if (ipo.category === "Mainboard" && e.minQty) ipo.lotSize = e.minQty;
        }
        if (!MANUAL[symbol]?.allotmentDate && e.allotMs)
          ipo.allotmentDate = fmtDate(e.allotMs);
        if (debug) extraDbg[ipo.name] = { nse: e };
      } catch {
        /* subscription / extra info nahi mila */
      }
    }),
  );

  // Abhi bhi issue size / lot size / allotment missing ho to ipowatch IPO details page
  const needExtra = [...map.values()]
    .filter((i) => (!i.issueSizeCr || !i.lotSize) && i.status !== "Listed")
    .slice(0, 16);
  await Promise.all(
    needExtra.map(async (ipo) => {
      const link = matchKey(gd.links, ipo.name);
      if (!link) return;
      try {
        const e = await fetchIpoWatchExtra(link.url);
        if (!ipo.issueSizeCr && e.issueSizeCr) ipo.issueSizeCr = e.issueSizeCr;
        if (!ipo.lotSize && e.lotSize) ipo.lotSize = e.lotSize;
        if (!MANUAL[symOf(ipo)]?.allotmentDate && e.allotMs)
          ipo.allotmentDate = fmtDate(e.allotMs);
        if (debug) extraDbg[ipo.name] = { ...(extraDbg[ipo.name] as object), ipowatch: e, url: link.url };
      } catch (err) {
        if (debug) extraDbg[ipo.name] = { ...(extraDbg[ipo.name] as object), ipowatchError: String(err) };
      }
    }),
  );
  if (debug) dbg.extra = extraDbg;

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
        ipo.listedAt = await fetchListingPrice(symOf(ipo), ipo.category, lm, cookie);
      }),
  );

  const order: Record<Status, number> = { Live: 0, Upcoming: 1, Closed: 2, Listed: 3 };
  const BIG = Number.MAX_SAFE_INTEGER;
  const ipos = [...map.values()]
    // Upcoming IPO ka price band aksar abhi announce nahi hota, isliye use drop nahi karte
    .filter((i) => i.name && (i.priceHigh > 0 || i.status === "Upcoming" || i.status === "Live"))
    .sort((a, b) => {
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      if (a.status === "Live") return (a.closeTs ?? BIG) - (b.closeTs ?? BIG); // jo pehle band hoga
      if (a.status === "Upcoming") return (a.openTs ?? BIG) - (b.openTs ?? BIG); // jo pehle khulega
      if (a.status === "Listed") return (b.listingTs ?? 0) - (a.listingTs ?? 0); // naya listing upar
      return 0;
    });

  return { ipos, warnings, debug: debug ? dbg : undefined };
}

import manual from "@/data/manual.json";
import {
  ISSUE_SIZE_MIN_SOURCES,
  ISSUE_SIZE_TOLERANCE,
  LOT_SIZE_MIN_SOURCES,
} from "./config";
import { consensus, nseIssueCandidates, type Candidate } from "./consensus";
import { fetchAllSources } from "./sources";
import { fetchRetailLive, mergeRetailLive, type LiveCand } from "./retail-live";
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

export function subscriptionFromDetail(detail: unknown) {
  // Har category ki sirf EK row rakhte hain: jisme asli (non-zero) subscription ho wahi jeetti hai.
  // (NSE response me kabhi ek category ki 2 rows aati hain; khali row asli data ko mita deti thi.)
  const rows: Record<string, BreakupRow> = {};
  let retailApps = { applied: 0, reserved: 0 };

  const put = (label: string, r: BreakupRow, apps?: { applied: number; reserved: number }) => {
    const old = rows[label];
    const better = !old || (!(old.times > 0) && r.times > 0) || (!(old.offered > 0) && r.offered > 0 && !(old.times > 0));
    if (!better) return;
    rows[label] = r;
    if (label === "Retail" && apps) retailApps = apps;
  };

  for (const row of findBidRows(detail)) {
    const cat = String(row.category ?? "").toLowerCase();
    const offered = num(row.noOfSharesOffered);
    const bid = num(pick(row, ["noOfsharesBid", "noOfSharesBid"]));
    const times =
      num(row.noOfTime) || (offered > 0 && bid > 0 ? Math.round((bid / offered) * 100) / 100 : 0);
    const r = (label: string): [string, BreakupRow] => [label, { label, offered, bid, times }];

    if (/^(total|overall|grand total)/.test(cat.trim()) || cat.includes("total subscription")) {
      put(...r("Total"));
    } else if (cat.includes("retail") || /\brii\b/.test(cat)) {
      // Kuch NSE responses me application count bhi hota hai; ho to use karte hain.
      let applied = num(
        pick(row, ["noOfApplications", "totalApplications", "applications", "noOfApplication"]),
      );
      const reserved = num(pick(row, ["reservedApplications", "noOfApplicationsReserved"]));
      if (!applied) {
        for (const [k, v] of Object.entries(row)) {
          if (typeof v !== "object" && /applic/i.test(k) && !/reserv/i.test(k) && num(v) > 0) {
            applied = num(v);
            break;
          }
        }
      }
      put(...r("Retail"), { applied, reserved });
    } else if (cat.includes("qualified") || /\bqibs?\b/.test(cat)) {
      put(...r("QIB"));
    } else if (/non[\s-]*institution|\bnii\b|\bnib\b|\bhni\b|\bsnii\b|\bbnii\b/.test(cat)) {
      const has10 = /10\s*(lakh|lac|l\b)/.test(cat);
      const isBig =
        /\bbnii\b|\bbig\b/.test(cat) ||
        (has10 && /(above|more than|over|exceed|>)/.test(cat) && !/(up\s*to|upto|below|less than)/.test(cat));
      const isSmall =
        /\bsnii\b|small/.test(cat) ||
        (has10 && /(up\s*to|upto|below|less than|2\s*(lakh|lac)|2\s*to|2-|between)/.test(cat));
      put(...r(isBig ? "bNII" : isSmall ? "sNII" : "NII"));
    } else if (cat.includes("employee")) {
      put(...r("Employee"));
    }
  }

  // Total row kabhi alag unit me aati hai (jaise crore shares). Sabhi categories ke shares jodke
  // sahi Total banate hain, taaki table ke upar-neeche ke numbers mel khayein.
    const parts = Object.values(rows).filter((r) => r.label !== "Total");
  const sumOff = parts.reduce((s, r) => s + r.offered, 0);
  const sumBid = parts.reduce((s, r) => s + r.bid, 0);
  const tot = rows.Total;
  if (sumOff > 0 && sumBid > 0) {
    const sameUnit = !!tot && tot.offered > 0 && Math.abs(tot.offered - sumOff) / sumOff < 0.01;
    rows.Total = {
      label: "Total",
      offered: sameUnit ? tot.offered : sumOff,
      bid: sameUnit ? tot.bid : sumBid,
      times: tot?.times || Math.round((sumBid / sumOff) * 100) / 100,
    };
  }

  const order = ["QIB", "bNII", "sNII", "NII", "Retail", "Employee", "Total"];
  const breakup = order.map((l) => rows[l]).filter((r): r is BreakupRow => !!r && (r.offered > 0 || r.bid > 0 || r.times > 0));
  const t = (l: string) => rows[l]?.times || 0;
  const nii = t("NII");
  const retail = rows.Retail;
  return {
    overallSub: t("Total") || undefined,
    retailSub: t("Retail"),
    sniiSub: t("sNII") || nii,
    bniiSub: t("bNII") || nii,
    qibSub: t("QIB") || undefined,
    breakup: breakup.length ? breakup : undefined,
    retailSharesOffered: retail?.offered || undefined,
    retailSharesBid: retail?.bid || undefined,
    retailAppsApplied: retailApps.applied || undefined,
    retailAppsReserved: retailApps.reserved || undefined,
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
    if (/issue\s*size|total\s*issue|total\s*shares\s*(offered|issued)|shares\s*offered\s*to\s*public/.test(tl)) {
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

/** Vercel "next build" ke dauran true: build ko 60 sec ke andar rakhne ke liye bhaari fetch skip karte hain */
const BUILDING = process.env.NEXT_PHASE === "phase-production-build";

/** Promise itne ms me na aaye to fallback de deta hai (ek dheemi site poori site ko na roke) */
function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(fallback), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      () => {
        clearTimeout(t);
        resolve(fallback);
      },
    );
  });
}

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
    if (raw >= 2e7 && raw / 1e7 <= 60000) return Math.round((raw / 1e7) * 100) / 100; // rupees me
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
    str(raw, ["issueStartDate", "issueStartDt", "startDate", "ipoStartDate", "biddingStartDate", "bidStartDate", "openDate"]),
  );
  const close = parseDate(
    str(raw, ["issueEndDate", "issueEndDt", "endDate", "ipoEndDate", "biddingEndDate", "bidEndDate", "closeDate"]),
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
    str(raw, ["priceRange", "priceBand", "Price Band", "issuePrice", "price"]),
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
  let issueRaw = num(pick(raw, ["issueSize", "totalIssueSize", "issueSizeShares", "totalIssueSizeShares"]));
  if (!(issueRaw > 0)) {
    // Naam thoda alag ho (jaise "Issue Size (No. of shares)") to key scan karke dhundho
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "object") continue;
      if (/issue.*size|size.*issue|shares?offered|noofsharesoffered|totalshares/i.test(k.replace(/[\s_()-]/g, "")) && num(v) > 0) {
        issueRaw = num(v);
        break;
              }
    }
  }
  if (!(issueRaw > 0)) issueRaw = num(pick(raw, ["noOfSharesOffered", "noOfShares", "totalSharesOffered"]));

  const registrar = m.registrar ?? "Registrar";
  const regUrl =
    Object.entries(REGISTRARS).find(([k]) => registrar.toLowerCase().includes(k))?.[1] ??
    DEFAULT_ALLOTMENT_URL;

  // noOfTotalMeantcons = NSE+BSE (consolidated); noOfTime = sirf NSE
  const consolidated = num(raw.noOfTotalMeantcons);
  const overall = consolidated || num(pick(raw, ["noOfTime", "subscriptionTimes"]));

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
    // Category-wise subscription yahan nahi pata: overall ko sab me copy karna galat data dikhata tha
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
async function fetchListingPrice(
  symbol: string,
  category: "Mainboard" |"SME",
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
    listingTs: r.listingMs ?? undefined,
    priceLow: r.priceLow,
    priceHigh: r.priceHigh,
    lotSize: r.lotSize,
    lotSizeVerified: r.lotSize > 0 ? false : undefined,
    issueSizeCr: r.issueSizeCr,
    issueSizeVerified: r.issueSizeCr > 0 ? false : undefined,
    gmp: 0,
    registrar: "Registrar",
    allotmentUrl: DEFAULT_ALLOTMENT_URL,
    retailSub: 0,
    sniiSub: 0,
    bniiSub: 0,
  };
}

export async function getIpos(
  debug = false,
): Promise<{ ipos: Ipo[]; warnings: string[]; debug?: Record<string, unknown> }> {
  const warnings: string[] = [];
  const dbg: Record<string, unknown> = {};

  // Ye dono NSE ke saath-saath chalte hain; fail hone par warning nahi dikhate
  const listedPromise = fetchListed().catch(() => [] as ListedRow[]);
  const extPromise = BUILDING
    ? Promise.resolve({ rows: [] as ExtIpo[], errors: ["build"] })
    : withTimeout(fetchExtIpos(), 12000, { rows: [] as ExtIpo[], errors: ["ext list timeout"] });
  const cookie = await getCookie();

  const settle = async (label: string, path: string, quiet = false) => {
    try {
      return toArray(await nseGet(path, cookie));
    } catch (e) {
      if (!quiet) warnings.push(`${label}: ${(e as Error).message}`);
      else dbg[label + "Error"] = (e as Error).message;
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
  const [current, upcoming, upcomingSme, past] = await Promise.all([
    settle("current", "/api/ipo-current-issue"),
    settle("upcoming", "/api/all-upcoming-issues?category=ipo"),
    settle("upcomingSme", "/api/all-upcoming-issues?category=sme", true),
    settle("past", pastPath),
  ]);

  dbg.feedRows = {
    current: current.length,
    upcoming: upcoming.length,
    upcomingSme: upcomingSme.length,
    past: past.length,
  };
  if (debug && upcoming[0]) dbg.upcomingSampleRow = upcoming[0];
  if (debug && upcomingSme[0]) dbg.upcomingSmeSampleRow = upcomingSme[0];
  if (debug && current[0]) dbg.currentSampleRow = current[0];
  if (debug && past[0]) dbg.pastSampleRow = past[0];

  const map = new Map<string, Ipo>();
  const listingMsById = new Map<string, number>();
  const issueRawById = new Map<string, number>();
  const lotRawById = new Map<string, number>();
  const consById = new Map<string, number>();
  for (const [rows, src, forceCat] of [
    [past, "past", undefined],
    [upcoming, "upcoming", undefined],
    [upcomingSme, "upcoming", "SME"],
    [current, "current", undefined],
  ] as const) {
    for (const r of rows) {
      const b = build(r, src, forceCat);
      if (b) {
        map.set(b.ipo.id, b.ipo); // later sources (current) win
        const cons = num(r.noOfTotalMeantcons);
        if (cons > 0) consById.set(b.ipo.id, cons);
        issueRawById.set(b.ipo.id, b.issueRaw);
        lotRawById.set(b.ipo.id, b.lotRaw);
        if (b.listingMs !== null) listingMsById.set(b.ipo.id, b.listingMs);
      }
    }
  }
  const symOf = (ipo: Ipo) => ipo.id.replace(/-[^-]*$/, "");

  // Listed IPO ka listing price: ipowatch table se (manual.json upar rehta hai)
  const listedRows = await listedPromise;
  dbg.ipowatchListedRows = listedRows.length;
  for (const ipo of map.values()) {
    if (ipo.status === "Listed" && !ipo.listedAt) {
      const lr = matchKey(listedRows, ipo.name);
      if (lr) ipo.listedAt = lr.listPrice;
    }
  }

  // NSE ipo-detail: subscription (Live/Closed/Listed) + issue size / lot size ke candidates
  const manualSet = (ipo: Ipo) => !!MANUAL[symOf(ipo)];
  const detailRaw = new Map<string, Extra>();
  // Live pehle, phir Closed, phir Upcoming, sabse last Listed (sab ke liye subscription chahiye)
  const detailPrio: Record<Status, number> = { Live: 0, Closed: 1, Upcoming: 2, Listed: 3 };
  const detailTargets = [...map.values()]
    .sort((a, b) => detailPrio[a.status] - detailPrio[b.status])
    .slice(0, BUILDING ? 0 : 100);
  const fetchDetail = async (ipo: Ipo) => {
    const symbol = symOf(ipo);
    const series = ipo.id.split("-").pop();
    const path = `/api/ipo-detail?symbol=${encodeURIComponent(symbol)}&series=${series}`;
        let d: unknown;
    try {
      d = await nseGet(path, cookie);
    } catch {
      // NSE kabhi ek baar me mana kar deta hai: thodi der baad ek baar aur
      await new Promise((r) => setTimeout(r, 400));
      try {
        d = await nseGet(path, cookie);
      } catch {
        return; /* subscription / extra info nahi mila */
      }
    }
    if (ipo.status !== "Upcoming") {
      const s = subscriptionFromDetail(d);
      if (s.retailSub || s.sniiSub || s.bniiSub || s.qibSub || s.overallSub) {
        // sirf asli (non-zero) values likhte hain, purani value zero se mat mitao
        Object.assign(ipo, Object.fromEntries(Object.entries(s).filter(([, v]) => !!v)));
      }
    }
    const cons = consById.get(ipo.id);
    if (cons) ipo.overallSub = cons; // detail ka NSE-only total isko na mitaye
    if (debug && !dbg.detailTitlesSample) dbg.detailTitlesSample = kvPairs(d).slice(0, 60).map(([t, v]) => `${t} = ${v}`);
    const e = extraFromDetail(d);
    detailRaw.set(ipo.id, e);
    if (!MANUAL[symbol]?.allotmentDate && e.allotMs) ipo.allotmentDate = fmtDate(e.allotMs);
  };
  // Ek saath 10 se zyada nahi: NSE bahut saari parallel requests ko block kar deta hai
  // Time budget: 12 sec se zyada nahi (baaki kaam aur API ka maxDuration bachna chahiye)
  const detailDeadline = Date.now() + 12000;
  for (let i = 0; i < detailTargets.length && Date.now() < detailDeadline; i += 10) {
    await Promise.all(detailTargets.slice(i, i + 10).map(fetchDetail));
  }

  // Issue size + lot size: pehle 2+ sources ka cross-check (pakka). Na mile to NSE ka andaza (~ ke saath).
  // Bahari sites sirf pehle 25 IPO ke liye (zyada requests se site slow na ho).
  const xcheck = [...map.values()]
    .filter((i) => !manualSet(i) || !MANUAL[symOf(i)]?.issueSizeCr || !MANUAL[symOf(i)]?.lotSize)
    .sort((a, b) => Number(a.status === "Listed") - Number(b.status === "Listed"));
  const xDbg: Record<string, unknown> = {};
  await Promise.all(
    xcheck.map(async (ipo, idx) => {
      const man = MANUAL[symOf(ipo)] ?? {};
      const ext = !BUILDING && idx < 30 ? await withTimeout(fetchAllSources(ipo.name), 15000, []) : [];
      const det = detailRaw.get(ipo.id);

      if (!man.issueSizeCr) {
        const rawList = [issueRawById.get(ipo.id) ?? 0, ...(det?.issueRaw ?? [])];
        const cands: Candidate[] = [
          ...nseIssueCandidates(rawList, ipo.priceHigh),
          ...(det?.issueCr ?? []).map((v) => ({ src: "nse", value: v })),
          ...ext.map((x) => ({ src: x.src, value: x.issueSizeCr })),
        ];
        const r = consensus(cands, {
          minSources: ISSUE_SIZE_MIN_SOURCES,
          tolerance: ISSUE_SIZE_TOLERANCE,
          preferSrc: "nse",
        });
        if (r.confirmed) {
          ipo.issueSizeCr = Math.round(r.value * 100) / 100;
          ipo.issueSizeVerified = true;
          ipo.issueSizeSources = r.sources;
        } else {
          // Pakka nahi hua: pehle NSE ka andaza, wo bhi na ho to bahari source ki akeli value (~ ke saath)
          let g = nseIssueGuess(rawList, det?.issueCr ?? [], ipo.priceHigh);
          let src = "nse";
          // NSE aksar fresh issue ya anchor ke bina hissa deta hai: bahari source bada total de to wahi lo
          for (const x of ext) {
            if (x.issueSizeCr > g) {
              g = x.issueSizeCr;
              src = x.src;
            }
          }
          if (ipo.category === "SME" && g > 500) g = 0; // SME me itna bada size galat parse hai
          if (!(g > 0)) {
            const e1 = consensus(
              ext.map((x) => ({ src: x.src, value: x.issueSizeCr })),
              { minSources: 1, tolerance: ISSUE_SIZE_TOLERANCE },
            );
            if (e1.value > 0) {
              g = Math.round(e1.value * 100) / 100;
              src = e1.sources[0] ?? "ext";
            }
          }
          ipo.issueSizeCr = g;
          ipo.issueSizeVerified = g > 0 ? false : undefined;
          ipo.issueSizeSources = g > 0 ? [src] : undefined;
        }
        if (debug) xDbg[ipo.name + " [issueSize]"] = { cands, result: r };
      }

      if (!man.lotSize) {
        const nseLots = [lotRawById.get(ipo.id) ?? 0, ...(det?.lot ?? [])];
        if (ipo.category === "Mainboard" && det?.minQty) nseLots.push(det.minQty);
        const cands: Candidate[] = [
          ...nseLots.filter((v) => v > 0).map((v) => ({ src: "nse", value: v })),
          ...ext.map((x) => ({ src: x.src, value: x.lotSize })),
        ];
        const r = consensus(cands, { minSources: LOT_SIZE_MIN_SOURCES, tolerance: 0, preferSrc: "nse" });
        if (r.confirmed) {
          ipo.lotSize = r.value;
          ipo.lotSizeVerified = true;
          ipo.lotSizeSources = r.sources;
        } else {
          let one = nseLots.find((v) => v > 0) ?? 0;
          let src = "nse";
          if (!(one > 0)) {
            const e1 = consensus(
              ext.map((x) => ({ src: x.src, value: x.lotSize })),
              { minSources: 1, tolerance: 0 },
            );
            if (e1.value > 0) {
              one = e1.value;
              src = e1.sources[0] ?? "ext";
            }
          }
          ipo.lotSize = one;
          ipo.lotSizeVerified = one > 0 ? false : undefined;
          ipo.lotSizeSources = one > 0 ? [src] : undefined;
        }
        if (debug) xDbg[ipo.name + " [lotSize]"] = { cands, result: r };
      }
      if (debug) xDbg[ipo.name + " [external]"] = ext;
    }),
  );
  if (debug) dbg.crossCheck = xDbg;

  // Extra list (BSE SME + jo IPO NSE feed me nahi): naye IPO jodte hain, purano ke khali fields bharte hain
  const extRes = await extPromise;
  dbg.extList = { rows: extRes.rows.length, errors: extRes.errors };
  const coreOf = (n: string) => nameKey(n);
    let extAdded = 0;
  for (const r of extRes.rows) {
    const rk = coreOf(r.name);
    const sameName = (a: string, b: string) => {
      if (!a || !b) return false;
      if (a === b) return true;
      const [short, long] = a.length <= b.length ? [a, b] : [b, a];
      // chhota naam kam se kam 2 shabd ka ho, tabhi "prefix" match maano
      return short.split(" ").length >= 2 && long.startsWith(short + " ");
    };
    const existing = [...map.values()].find((i) => sameName(coreOf(i.name), rk));
    if (existing) {
      if (!(existing.issueSizeCr > 0) && r.issueSizeCr > 0) {
        existing.issueSizeCr = r.issueSizeCr;
        existing.issueSizeVerified = false;
      }
      if (!(existing.lotSize > 0) && r.lotSize > 0) {
        existing.lotSize = r.lotSize;
        existing.lotSizeVerified = false;
      }
      if (!(existing.priceHigh > 0) && r.priceHigh > 0) {
        existing.priceLow = r.priceLow;
        existing.priceHigh = r.priceHigh;
      }
      if (!existing.listingTs && r.listingMs) {
        existing.listingTs = r.listingMs;
        existing.listingDate = fmtDate(r.listingMs);
      }
      continue;
    }
    const n = ipoFromExt(r, t);
    // bahut purana band/listed IPO mat jodo
    if (n.status === "Listed" && r.closeMs < t - 45 * DAY) continue;
    if (r.closeMs < t - 120 * DAY) continue;
    map.set(n.id, n);
    extAdded++;
  }
  dbg.extAdded = extAdded;

  // Slug unique rakho (do IPO ka naam milta-julta ho to symbol jod do)
  const usedSlugs = new Set<string>();
  for (const ipo of map.values()) {
    if (usedSlugs.has(ipo.slug)) ipo.slug = `${ipo.slug}-${symOf(ipo).toLowerCase().replace(/[^a-z0-9]+/g, "")}`;
    usedSlugs.add(ipo.slug);
  }

  // Retail live data (applications + retail x): Live aur abhi band hue IPO ke liye, kai sources se.
  // NSE sirf shares deta hai; asli application count aur taaza retail x baaki sources se aata hai.
  const liveRetail = [...map.values()].filter(
    (i) =>
      !BUILDING &&
      (i.status === "Live" || (i.status === "Closed" && t - (i.closeTs ?? 0) < 5 * DAY)) &&
      !i.id.startsWith("ext-"),
  );
  const liveDbg: Record<string, unknown> = {};
  await Promise.all(
    liveRetail.slice(0, 12).map(async (ipo) => {
      const cands = await withTimeout(fetchRetailLive(ipo.name), 10000, [] as LiveCand[]);
      mergeRetailLive(ipo, cands);
      if (debug) liveDbg[ipo.name] = { cands, retailSub: ipo.retailSub, apps: ipo.retailAppsApplied, srcs: ipo.retailAppsSources };
    }),
  );
  if (debug) dbg.retailLive = liveDbg;

  // Reserved applications = retail shares reserved / lot size (har applicant ko kam se kam 1 lot)
  for (const ipo of map.values()) {
    if (!ipo.retailAppsReserved && ipo.retailSharesOffered && ipo.lotSize > 0)
      ipo.retailAppsReserved = Math.floor(ipo.retailSharesOffered / ipo.lotSize);
  }

  // Listed IPO ka listing price: ipowatch se nahi mila to NSE historical/quote se
  await Promise.all(
    [...map.values()]
      .filter((i) => i.status === "Listed" && !i.listedAt && !i.id.startsWith("ext-"))
      .map(async (ipo) => {
        const lm = listingMsById.get(ipo.id) ?? ipo.listingTs;
        if (!lm || lm > todayIST()) return;
        ipo.listedAt = await fetchListingPrice(symOf(ipo), ipo.category, lm, cookie);
      }),
  );

  // Dates ke hisaab se status pakka karo (band ho chuka IPO Closed me, list ho chuka Listed me)
  for (const ipo of map.values()) ipo.status = effectiveStatus(ipo);

  const order: Record<Status, number> = { Live: 0, Upcoming: 1, Closed: 2, Listed: 3 };
  const BIG = Number.MAX_SAFE_INTEGER;
  const ipos = [...map.values()]
    // Upcoming IPO ka price band aksar abhi announce nahi hota, isliye use drop nahi karte
    .filter((i) => i.name && (i.priceHigh > 0 || i.status === "Upcoming" || i.status === "Live" || i.status === "Closed"))
    .sort((a, b) => {
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      if (a.status === "Live") return (a.closeTs ?? BIG) - (b.closeTs ?? BIG); // jo pehle band hoga
      if (a.status === "Upcoming") return (a.openTs ?? BIG) - (b.openTs ?? BIG); // jo pehle khulega
      if (a.status === "Closed") return (b.closeTs ?? 0) - (a.closeTs ?? 0); // abhi band hua upar
      if (a.status === "Listed") return (b.listingTs ?? b.closeTs ?? 0) - (a.listingTs ?? a.closeTs ?? 0); // naya listing upar
      return 0;
    });

  return { ipos, warnings, debug: debug ? dbg : undefined };
}

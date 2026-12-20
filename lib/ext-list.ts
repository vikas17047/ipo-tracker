/**
 * Extra IPO list (NSE ke alawa): BSE SME aur jo IPO NSE feed me nahi aate unke liye.
 *
 * Chittorgarh / IPO Watch ke list pages ki tables padhte hain. Column ka naam dekh kar
 * khud pehchante hain (Company, Open, Close, Listing, Price, Issue size, Lot), isliye
 * column ka order badal jaye tab bhi chalta hai. Page badal jaye ya band ho to chupchap
 * khali list milti hai (baaki site chalti rehti hai).
 */
import { SOURCE_REVALIDATE_S } from "./config";
import { htmlToText, num, parseCr } from "./text";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export const EXT_LIST_URLS: Array<{ id: string; url: string }> = [
  { id: "chittorgarh", url: "https://www.chittorgarh.com/report/ipo-in-india-list-main-board-sme/82/" },
  { id: "ipowatch", url: "https://ipowatch.in/upcoming-ipo-calendar-ipo-list/" },
  { id: "ipocentral", url: "https://ipocentral.in/ipo-calendar/" },
  { id: "ipocentral2", url: "https://ipocentral.in/upcoming-ipos/" },
];

export interface ExtIpo {
  src: string;
  name: string;
  category: "Mainboard" | "SME";
  exchange: string;
  openMs: number | null;
  closeMs: number;
  listingMs: number | null;
  priceLow: number;
  priceHigh: number;
  lotSize: number;
  issueSizeCr: number;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function istYear(): number {
  return new Date(Date.now() + 5.5 * 3600 * 1000).getUTCFullYear();
}

/** "Dec 22, 2026", "22 Dec 2026", "22-Dec-2026", "2026-12-22", "22/12/2026", "22 Dec" */
export function parseAnyDate(raw: string): number | null {
  const s = raw.replace(/\s+/g, " ").trim();
  if (!s) return null;
  let m = s.match(/(\d{1,2})(?:st|nd|rd|th)?[\s\-/]([A-Za-z]{3})[a-z]*[\s\-/,]*(\d{4})/);
  if (m) {
    const mi = MONTHS.indexOf(m[2].toLowerCase());
    if (mi >= 0) return Date.UTC(+m[3], mi, +m[1]);
  }
  m = s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/);
  if (m) {
    const mi = MONTHS.indexOf(m[1].toLowerCase());
    if (mi >= 0) return Date.UTC(+m[3], mi, +m[2]);
  }
  m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  // saal likha na ho ("22 Dec" / "Dec 22")
  m = s.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})/);
  if (m) {
    const mi = MONTHS.indexOf(m[2].toLowerCase());
    if (mi >= 0) return Date.UTC(istYear(), mi, +m[1]);
  }
  m = s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?!\d)/);
  if (m) {
    const mi = MONTHS.indexOf(m[1].toLowerCase());
    if (mi >= 0) return Date.UTC(istYear(), mi, +m[2]);
  }
  return null;
}

function parsePrice(s: string): { low: number; high: number } {
  const nums = (s.replace(/,/g, "").match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => n > 0);
  if (nums.length === 0) return { low: 0, high: 0 };
  return { low: Math.min(...nums), high: Math.max(...nums) };
}

function parseSize(s: string): number {
  if (!s) return 0;
  if (/(cr|crore|lakh|lac|mn|million)/i.test(s)) return parseCr(s);
  const n = num(s);
  return n > 0 && n < 100000 ? Math.round(n * 100) / 100 : 0;
}

function cellsOf(rowHtml: string): string[] {
  const out: string[] = [];
  const re = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rowHtml)) !== null) out.push(htmlToText(m[1]));
  return out;
}

type ColMap = {
  name: number;
  open: number;
  close: number;
  listing: number;
  price: number;
  size: number;
  lot: number;
  exch: number;
};

function mapHeader(cells: string[]): ColMap | null {
  const find = (re: RegExp) => cells.findIndex((c) => re.test(c.toLowerCase()));
  const map: ColMap = {
    name: find(/company|issuer|ipo name|^name|^ipo$/),
    open: find(/open/),
    close: find(/clos/),
    listing: find(/listing\s*date|^listing$|list\s*date/),
    price: find(/price/),
    size: find(/issue\s*size|size/),
    lot: find(/lot/),
    exch: find(/exchange|platform|^type|listing\s*at|listing\s*on/),
  };
  return map.name >= 0 && map.open >= 0 && map.close >= 0 ? map : null;
}

function parseHtml(html: string, src: string): ExtIpo[] {
  const out: ExtIpo[] = [];
  const tableRe = /<table\b[\s\S]*?<\/table>/gi;
  let tm: RegExpExecArray | null;
  while ((tm = tableRe.exec(html)) !== null) {
    const tableHtml = tm[0];
    // table se thoda pehle ka text (heading me "SME" / "Mainboard" likha hota hai)
    const before = htmlToText(html.slice(Math.max(0, tm.index - 600), tm.index)).slice(-160).toLowerCase();
    const rows = tableHtml.match(/<tr\b[\s\S]*?<\/tr>/gi) ?? [];
    let cols: ColMap | null = null;
    for (const row of rows) {
      const cells = cellsOf(row);
      if (cells.length < 3) continue;
      if (!cols) {
        cols = mapHeader(cells);
        continue;
      }
      const name = (cells[cols.name] ?? "").replace(/\s+/g, " ").trim();
      if (name.length < 4) continue;
      const openMs = parseAnyDate(cells[cols.open] ?? "");
      const closeMs = parseAnyDate(cells[cols.close] ?? "");
      if (closeMs === null) continue;
      if (openMs !== null && closeMs < openMs) continue;
      const exch = cols.exch >= 0 ? (cells[cols.exch] ?? "") : "";
      const exchL = exch.toLowerCase();
      const headingSme = before.lastIndexOf("sme") > before.lastIndexOf("main");
      const isSme =
        /sme|emerge/.test(exchL) || /\bsme\b/i.test(name) || (!/main/.test(exchL) && headingSme);
      const price = parsePrice(cols.price >= 0 ? (cells[cols.price] ?? "") : "");
      out.push({
        src,
        name: name.replace(/\s*(sme\s*)?ipo\s*$/i, "").trim() || name,
        category: isSme ? "SME" : "Mainboard",
        exchange: exch.trim(),
        openMs,
        closeMs,
        listingMs: cols.listing >= 0 ? parseAnyDate(cells[cols.listing] ?? "") : null,
        priceLow: price.low,
        priceHigh: price.high,
        lotSize: cols.lot >= 0 ? Math.round(num(cells[cols.lot] ?? "")) : 0,
        issueSizeCr: cols.size >= 0 ? parseSize(cells[cols.size] ?? "") : 0,
      });
    }
  }
  return out;
}

async function fetchHtml(url: string): Promise<string> {
  const r = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "en-IN,en;q=0.9" },
    next: { revalidate: SOURCE_REVALIDATE_S },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}

/** Sabhi list pages se IPO rows (duplicate naam ek hi baar). Kuch na mile to khali list. */
export async function fetchExtIpos(): Promise<{ rows: ExtIpo[]; errors: string[] }> {
  const errors: string[] = [];
  const all = await Promise.all(
    EXT_LIST_URLS.map(async (s) => {
      try {
        return parseHtml(await fetchHtml(s.url), s.id);
      } catch (e) {
        errors.push(`${s.id}: ${(e as Error).message}`);
        return [] as ExtIpo[];
      }
    }),
  );
  const seen = new Set<string>();
  const rows: ExtIpo[] = [];
  for (const r of all.flat()) {
    const key = r.name.toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    rows.push(r);
  }
  return { rows, errors };
}

/**
 * Chhote shared helpers: text cleanup, naam matching, number parsing.
 * (nse.ts aur sources.ts dono yahin se use karte hain)
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Raw = Record<string, any>;

export function pick(o: Raw, keys: string[]): unknown {
  for (const k of keys)
    if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
  return undefined;
}

export function str(o: Raw, keys: string[]): string {
  const v = pick(o, keys);
  return v === undefined ? "" : String(v).trim();
}

export function num(v: unknown): number {
  const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export function decodeEntities(t: string): string {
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

export function htmlToText(html: string): string {
  const noScripts = html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ");
  return decodeEntities(noScripts.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

/** "Sillverton Industries Limited" -> "sillverton industries" (matching ke liye) */
export function nameKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(limited|ltd|pvt|private|public|the|ipo|sme|mainboard)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Naam match: row ka naam NSE naam par khatam hota hai, ya NSE naam row ke
 * naam se shuru hota hai ("Mehta Hitech" vs "Mehta Hitech Industries").
 */
export function keyMatches(rowKey: string, core: string): boolean {
  if (!core) return false;
  if (
    rowKey === core ||
    rowKey.endsWith(" " + core) ||
    (core.split(" ").length >= 2 && rowKey.startsWith(core + " "))
  )
    return true;
  const words = rowKey.split(" ");
  for (const n of [3, 2]) {
    if (words.length < n) continue;
    const tail = words.slice(-n).join(" ");
    if (core === tail || core.startsWith(tail + " ")) return true;
  }
  return false;
}

/** Text ko crore me badalta hai: "₹ 1,850.5 Cr", "45 lakh", "12 mn" */
export function parseCr(v: string): number {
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

/** Page text se Issue size (crore me). "aggregating up to" sabse sahi (OFS + fresh dono jodke). */
export function parseIssueSizeCr(text: string): number {
  const agg = text.match(
    /aggregating\s+up\s+to\s*(?:\u20B9|Rs\.?)?\s*([\d,]+(?:\.\d+)?)\s*(Cr(?:ore)?s?|Lakhs?|Lacs?)\b/i,
  );
  if (agg) return parseCr(`${agg[1]} ${agg[2]}`);
  const iss = text.match(
    /(?:Total\s*)?Issue\s*Size\s*[:\-]?\s*(?:\u20B9|Rs\.?)?\s*([\d,]+(?:\.\d+)?)\s*(Cr(?:ore)?s?|Lakhs?|Lacs?)\b/i,
  );
  if (iss) return parseCr(`${iss[1]} ${iss[2]}`);
  return 0;
}

export function parseLotSize(text: string): number {
  const lot = text.match(/(?:Market\s*)?Lot\s*Size\s*[:\-]?\s*([\d,]+)/i);
  return lot && num(lot[1]) > 0 ? num(lot[1]) : 0;
}

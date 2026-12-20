/**
 * Bahari sources (NSE ke alawa) jahan se issue size / lot size cross-check hota hai.
 *
 * Har source ek "adapter" hai: ek listing page jahan se IPO ke detail-page ka link
 * milta hai, aur detail page ka text jisse values nikalti hain. Koi source down ho
 * ya HTML badal jaye to wo chupchap skip ho jata hai (baaki sources chalte rehte hain).
 * Naya source jodna ho to neeche SOURCES me ek entry add karo.
 */
import { SOURCE_REVALIDATE_S } from "./config";
import { htmlToText, keyMatches, nameKey, parseIssueSizeCr, parseLotSize } from "./text";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export interface SourceInfo {
  issueSizeCr: number; // 0 = page par nahi mila
  lotSize: number;
}

interface Adapter {
  id: string;
  /** Jis page par saare IPO ke links milte hain (list/calendar page) */
  listUrls: string[];
  /** Detail page ke href ka pattern (host ke relative ya absolute) */
  linkRe: RegExp;
  base: string;
}

export const SOURCES: Adapter[] = [
  {
    id: "ipowatch",
    base: "https://ipowatch.in",
    listUrls: [
      "https://ipowatch.in/ipo-grey-market-premium-latest-ipo-gmp/",
      "https://ipowatch.in/upcoming-ipo-calendar-ipo-list/",
    ],
    linkRe: /^(?:https?:\/\/(?:www\.)?ipowatch\.in)?\/((?:ipo\/)?[a-z0-9-]+?-ipo-details)\/?$/i,
  },
  {
    id: "chittorgarh",
    base: "https://www.chittorgarh.com",
    listUrls: ["https://www.chittorgarh.com/report/ipo-in-india-list-main-board-sme/82/"],
    linkRe: /^(?:https?:\/\/(?:www\.)?chittorgarh\.com)?\/(ipo\/[a-z0-9-]+\/\d+)\/?$/i,
  },
  {
    id: "ipocentral",
    base: "https://ipocentral.in",
    listUrls: ["https://ipocentral.in/ipo-calendar/", "https://ipocentral.in/upcoming-ipos/"],
    linkRe: /^(?:https?:\/\/(?:www\.)?ipocentral\.in)?\/([a-z0-9-]+-ipo)\/?$/i,
  },
];

type Link = { key: string; url: string };

async function fetchText(url: string, ms = 7000, revalidate = SOURCE_REVALIDATE_S): Promise<string> {
  const r = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "en-IN,en;q=0.9" },
    next: { revalidate },
    signal: AbortSignal.timeout(ms),
  });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}

/** List page ke <a> tags me se IPO detail links nikalta hai: key = company naam */
export function extractLinks(html: string, a: Adapter): Link[] {
  const out: Link[] = [];
  const seen = new Set<string>();
  const re = /<a\b[^>]*?href=["']([^"'#?]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const href = m[1].trim();
    const lm = href.match(a.linkRe);
    if (!lm) continue;
    const anchorText = htmlToText(m[2]);
    // naam anchor text se, na mile to url slug se
    const slug = (lm[1] ?? "").split("/").filter((p) => p && !/^\d+$/.test(p) && p !== "ipo").pop() ?? "";
    const key = nameKey(anchorText.length > 3 ? anchorText : slug.replace(/-/g, " "));
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, url: href.startsWith("http") ? href : a.base + (href.startsWith("/") ? "" : "/") + href });
  }
  return out;
}

const linkCache = new Map<string, Promise<Link[]>>();
function linksFor(a: Adapter): Promise<Link[]> {
  let p = linkCache.get(a.id);
  if (!p) {
    p = Promise.all(
      a.listUrls.map((u) =>
        fetchText(u)
          .then((h) => extractLinks(h, a))
          .catch(() => [] as Link[]),
      ),
    ).then((x) => x.flat());
    linkCache.set(a.id, p);
    // module-level cache 10 min me clear (serverless instance lambi chale to bhi purana na rahe)
    setTimeout(() => linkCache.delete(a.id), 10 * 60 * 1000).unref?.();
  }
  return p;
}

/** Ek IPO ke liye ek source se values laata hai. null = is source par IPO mila hi nahi. */
export async function fetchFromSource(
  a: Adapter,
  ipoName: string,
): Promise<{ info: SourceInfo; url: string } | null> {
  const core = nameKey(ipoName);
  const link = (await linksFor(a)).find((l) => keyMatches(l.key, core) || keyMatches(core, l.key));
  if (!link) return null;
  const text = htmlToText(await fetchText(link.url));
  // Page par kisi aur IPO ka naam hi na ho to galat page mat padho
  if (!text.toLowerCase().includes(core.split(" ")[0])) return null;
  return { info: { issueSizeCr: parseIssueSizeCr(text), lotSize: parseLotSize(text) }, url: link.url };
}

export interface ExternalResult {
  src: string;
  issueSizeCr: number;
    lotSize: number;
  url?: string;
  error?: string;
}

/** Sabhi sources se parallel me. Koi fail ho to uska error likh ke baaki chalte hain. */
export async function fetchAllSources(ipoName: string): Promise<ExternalResult[]> {
  return Promise.all(
    SOURCES.map(async (a): Promise<ExternalResult> => {
      try {
        const r = await fetchFromSource(a, ipoName);
        if (!r) return { src: a.id, issueSizeCr: 0, lotSize: 0, error: "not found" };
        return { src: a.id, ...r.info, url: r.url };
      } catch (e) {
        return { src: a.id, issueSizeCr: 0, lotSize: 0, error: (e as Error).message };
      }
    }),
  );
  }


export interface LivePage {
  src: string;
  url?: string;
  text?: string;
  error?: string;
}

/**
 * Live retail data ke liye: har source ka page (ya subscription page) ka text, 60 sec cache.
 * Chittorgarh ka alag "ipo_subscription" page hota hai jisme category-wise bid details hoti hain.
 */
export async function fetchLivePages(ipoName: string, revalidate = 60): Promise<LivePage[]> {
  const core = nameKey(ipoName);
  return Promise.all(
    SOURCES.map(async (a): Promise<LivePage> => {
      try {
        const link = (await linksFor(a)).find((l) => keyMatches(l.key, core) || keyMatches(core, l.key));
        if (!link) return { src: a.id, error: "not found" };
        const urls =
          a.id === "chittorgarh" ? [link.url.replace("/ipo/", "/ipo_subscription/"), link.url] : [link.url];
        let text = "";
        let used = link.url;
        for (const u of urls) {
          try {
            text = htmlToText(await fetchText(u, 7000, revalidate));
            used = u;
            if (text) break;
          } catch {
            /* agla url try karo */
          }
        }
        if (!text) return { src: a.id, url: link.url, error: "page empty/blocked" };
        if (!text.toLowerCase().includes(core.split(" ")[0])) return { src: a.id, error: "wrong page" };
        return { src: a.id, url: used, text };
      } catch (e) {
        return { src: a.id, error: (e as Error).message };
      }
    }),
  );
}

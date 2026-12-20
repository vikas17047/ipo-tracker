import { fetchLivePages, type LivePage } from "./sources";
import type { Ipo } from "./types";

export interface LiveCand {
  src: string;
  retailTimes: number; // 0 = nahi mila
  retailApps: number; // 0 = nahi mila
}

const toNum = (s: string) => Number(s.replace(/,/g, ""));

export function parseRetailTimes(text: string): number {
  const re =
    /(?:Retail(?:\s+Individual)?(?:\s+Investors?)?(?:\s*\(\s*RII\s*\))?|RII|Individual\s+Investors?(?:\s*\(\s*RII\s*\))?)(?=[\s:|–-])(?:\s*Subscription)?\s*[:|–-]?\s*((?:[\d.,]+\s*(?:x|times)?\s*){1,6})/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const toks = m[1].trim().split(/\s+/);
    const cand = toks
      .map((t) => ({ raw: t, v: t.replace(/x$/i, "") }))
      .filter(({ raw, v }) => /^\d{1,3}\.\d{1,2}$/.test(v) || (/x$/i.test(raw) && /^\d{1,3}$/.test(v)))
      .map(({ v }) => Number(v));
    if (cand.length) {
      const v = cand[cand.length - 1];
      if (Number.isFinite(v) && v >= 0 && v < 1000) return v;
    }
  }
  return 0;
}

export function parseRetailApps(text: string): number {
  const label = String.raw`(?:Retail(?:\s+Individual)?(?:\s+Investors?)?(?:\s*\(\s*RII\s*\))?|RII|Individual\s+Investors?)`;
  const num = String.raw`(\d[\d,]{3,})`;
  const patterns = [
    new RegExp(label + String.raw`[^.]{0,80}?(?:No\.?\s*of\s*)?(?:Total\s+)?Applications?[^0-9]{0,30}` + num, "i"),
    new RegExp(String.raw`(?:Total\s+)?Applications?\s*\(\s*` + label + String.raw`\s*\)[^0-9]{0,30}` + num, "i"),
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const v = toNum(m[1]);
      if (Number.isFinite(v) && v >= 100 && v < 5e7) return v;
    }
  }
  return 0;
}

export function candsFromPages(pages: LivePage[]): LiveCand[] {
  return pages
    .filter((p) => p.text)
    .map((p) => ({ src: p.src, retailTimes: parseRetailTimes(p.text!), retailApps: parseRetailApps(p.text!) }));
}

export async function fetchRetailLive(ipoName: string): Promise<LiveCand[]> {
  return candsFromPages(await fetchLivePages(ipoName, 60));
}

export function pickFreshest(cands: { src: string; value: number }[]): { value: number; sources: string[]; agree: number } {
  const v = cands.filter((c) => Number.isFinite(c.value) && c.value > 0).sort((a, b) => b.value - a.value);
  if (v.length === 0) return { value: 0, sources: [], agree: 0 };
  let top = v[0];
  if (v.length >= 3 && top.value > v[1].value * 3) top = v[1];
  const same = v.filter((c) => Math.abs(c.value - top.value) <= top.value * 0.03);
  return { value: top.value, sources: [...new Set(same.map((s) => s.src))], agree: new Set(same.map((s) => s.src)).size };
}

export function mergeRetailLive(ipo: Ipo, live: LiveCand[]): void {
  ipo.retailLiveAt = new Date().toISOString();

  const subC = [
    { src: "nse", value: ipo.retailSub || 0 },
    ...live.map((l) => ({ src: l.src, value: l.retailTimes })),
  ];
  const sub = pickFreshest(subC);
  const positives = subC.filter((c) => c.value > 0);
  if (sub.value > 0) {
    ipo.retailSubSources = sub.sources;
    ipo.retailSubDisagree = positives.length >= 2 && sub.agree < 2;
    if (sub.value > (ipo.retailSub || 0) * 1.02 && !sub.sources.includes("nse")) {
      ipo.retailSub = sub.value;
      if (ipo.retailSharesOffered) ipo.retailSharesBid = Math.round(sub.value * ipo.retailSharesOffered);
      const row = ipo.breakup?.find((b) => b.label === "Retail");
      if (row) {
        row.times = sub.value;
        if (ipo.retailSharesBid) row.bid = ipo.retailSharesBid;
      }
    }
  }

  const apps = pickFreshest(live.map((l) => ({ src: l.src, value: l.retailApps })));
  if (apps.value > 0) {
    ipo.retailAppsApplied = Math.round(apps.value);
    ipo.retailAppsSources = apps.sources;
    ipo.retailAppsVerified = apps.agree >= 2;
  }

  if (ipo.retailSharesOffered && ipo.lotSize > 0)
    ipo.retailAppsReserved = Math.floor(ipo.retailSharesOffered / ipo.lotSize);
}

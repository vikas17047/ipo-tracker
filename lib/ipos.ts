import { unstable_cache } from "next/cache";
import { getIpos } from "./nse";
import { withSnapshot } from "./snapshot";
import { SAMPLE_IPOS } from "./sample";
import type { Ipo } from "./types";

/**
 * Server-side IPO data (pages, sitemap, metadata ke liye).
 * 60 sec cache: har visitor par NSE + 3 sites ko hit nahi karte.
 * Khali result cache nahi hona chahiye, isliye error throw karte hain (unstable_cache error cache nahi karta).
 */
const cached = unstable_cache(
  async () => {
    const { ipos, warnings } = await getIpos(false);
    if (ipos.length === 0) throw new Error(warnings[0] ?? "no IPO data");
    return { ipos: withSnapshot(ipos), updatedAt: new Date().toISOString() };
  },
  ["ipos-v2"],
  { revalidate: 60 },
);

export async function getServerIpos(): Promise<{ ipos: Ipo[]; updatedAt: string | null }> {
  try {
    return await cached();
  } catch {
    return { ipos: [], updatedAt: null };
  }
}

export async function getIpoBySlug(
  slug: string,
): Promise<{ ipo: Ipo; related: Ipo[]; updatedAt: string | null; isSample: boolean } | null> {
  const { ipos, updatedAt } = await getServerIpos();
  const ipo = ipos.find((i) => i.slug === slug);
  if (ipo) {
    const related = ipos
      .filter((i) => i.id !== ipo.id && i.status !== "Closed" && i.category === ipo.category)
      .slice(0, 4);
    return { ipo, related, updatedAt, isSample: false };
  }
  const sample = SAMPLE_IPOS.find((i) => i.slug === slug);
  if (sample) return { ipo: sample, related: [], updatedAt: null, isSample: true };
  return null;
}

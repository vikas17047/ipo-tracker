import saved from "@/data/snapshot.json";
import type { Ipo } from "./types";

/** Live data me jo kam ya gayab ho, use saved data (data/snapshot.json) se bharta hai */
export function withSnapshot(live: Ipo[]): Ipo[] {
  const old = new Map((saved as unknown as Ipo[]).map((i) => [i.slug, i]));
  const out = live.map((i) => {
    const s = old.get(i.slug);
    old.delete(i.slug);
    if (!s) return i;
    const r: Ipo = { ...i };
    // subscription bidding me sirf badhta hai, isliye bada number hi sahi (band hone par NSE-only kam aata hai)
    r.overallSub = Math.max(i.overallSub ?? 0, s.overallSub ?? 0) || undefined;
    r.retailSub = i.retailSub || s.retailSub;
    r.sniiSub = i.sniiSub || s.sniiSub;
    r.bniiSub = i.bniiSub || s.bniiSub;
    r.qibSub = i.qibSub || s.qibSub;
    r.breakup = i.breakup ?? s.breakup;
    r.listedAt = i.listedAt || s.listedAt;
    r.lotSize = i.lotSize || s.lotSize;
    const weak = !(i.issueSizeCr > 0) || i.issueSizeSources?.join() === "nse";
    if (weak && s.issueSizeCr > 0 && s.issueSizeSources?.join() !== "nse") {
      r.issueSizeCr = s.issueSizeCr;
      r.issueSizeSources = s.issueSizeSources;
      r.issueSizeVerified = s.issueSizeVerified;
    }
    return r;
  });
  // feed se hat chuke IPO bhi 60 din tak dikhte rahein
  const cutoff = Date.now() - 60 * 86400000;
  for (const s of old.values()) if ((s.closeTs ?? s.listingTs ?? 0) > cutoff) out.push(s);
  return out;
}

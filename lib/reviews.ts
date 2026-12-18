/**
 * IPO review: data/reviews/<slug>.json file se aata hai.
 * File hai = review dikhega. File nahi = page pehle jaisa hi rahega.
 */
export interface IpoReview {
  rhpUrl: string;
  reviewDate: string;
  riskScore: number; // 0 (green) se 100 (red)
  riskReasons: string[];
  review: string[]; // har item ek paragraph
}

function clean(list: unknown): string[] {
  return Array.isArray(list)
    ? list.filter((x): x is string => typeof x === "string" && x.trim() !== "")
    : [];
}

export async function getReview(slug: string): Promise<IpoReview | null> {
  // Sirf a-z, 0-9 aur "-" allow (file path ke liye safe)
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  try {
    const mod = await import(`@/data/reviews/${slug}.json`);
    const d = (mod.default ?? mod) as Record<string, unknown>;
    const review = clean(d.review);
    const rhpUrl = typeof d.rhpUrl === "string" ? d.rhpUrl.trim() : "";
    if (review.length === 0 || !(rhpUrl.startsWith("https://") || rhpUrl.startsWith("/rhp/"))) return null;
    const score = Number(d.riskScore);
    return {
      rhpUrl,
      reviewDate: typeof d.reviewDate === "string" ? d.reviewDate : "",
      riskScore: Number.isFinite(score) ? Math.min(100, Math.max(0, Math.round(score))) : 50,
      riskReasons: clean(d.riskReasons),
      review,
    };
  } catch {
    return null;
  }
}

export interface FinPeriod {
  label: string; // "FY24", "6M FY27"
  stub: boolean; // true = poore 12 mahine ka nahi (6M / 9M)
}

export interface FinMixItem {
  label: string;
  shares: Array<number | null>; // har period ke liye % (periods ke order me)
}

export interface Financials {
  /** standard = manufacturing/IT/consumer/service, bank_nbfc = Bank ya NBFC */
  kind: "standard" | "bank_nbfc";
  periods: FinPeriod[]; // purana -> naya
  /** Sab amounts Rs crore me */
  revenue: Array<number | null>;
  pat: Array<number | null>;
  ebitda?: Array<number | null>;
  cfo?: Array<number | null>;
  debt?: Array<number | null>;
  netWorth?: Array<number | null>;
  nii?: Array<number | null>; // Net Interest Income (bank/NBFC)
  nim?: Array<number | null>; // % (bank/NBFC)
  gnpa?: Array<number | null>; // % (bank/NBFC)
  nnpa?: Array<number | null>; // % (bank/NBFC)
  mix?: { basis: string; items: FinMixItem[] };
  customers?: { top5?: Array<number | null>; top10?: Array<number | null> };
}

export type RiskFactorKey =
  | "profitability"
  | "debt"
  | "valuation"
  | "cashflow"
  | "ofsAndPromoter"
  | "litigation"
  | "concentration"
  | "useOfProceeds";

export type RiskFactorScores = Partial<Record<RiskFactorKey, number>>;

export interface IpoReview {
  rhpUrl: string;
  reviewDate: string;
  riskScore: number; // 0 (green) se 100 (red)
  riskReasons: string[];
  factorScores: RiskFactorScores;
  review: string[]; // har item ek paragraph
  financials: Financials | null;
}

function clean(list: unknown): string[] {
  return Array.isArray(list)
    ? list.filter((x): x is string => typeof x === "string" && x.trim() !== "")
    : [];
}

function series(v: unknown, n: number): Array<number | null> | undefined {
  if (!Array.isArray(v) || v.length !== n) return undefined;
  const out = v.map((x) => (typeof x === "number" && Number.isFinite(x) ? x : null));
  return out.some((x) => x !== null) ? out : undefined;
}

/** Financial data safai: galat shape ya galat length ho to chart hi nahi banta (crash nahi). */
export function cleanFinancials(raw: unknown): Financials | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  if (!Array.isArray(d.periods)) return null;
  const periods: FinPeriod[] = d.periods
    .map((p) => {
      const o = (p ?? {}) as Record<string, unknown>;
      return typeof o.label === "string" && o.label.trim()
        ? { label: o.label.trim(), stub: o.stub === true }
        : null;
    })
    .filter((p): p is FinPeriod => p !== null);
  const n = periods.length;
  if (n < 2 || n !== d.periods.length) return null;

  const revenue = series(d.revenue, n);
  const pat = series(d.pat, n);
  if (!revenue || !pat) return null;

  const out: Financials = {
    kind: d.kind === "bank_nbfc" ? "bank_nbfc" : "standard",
    periods,
    revenue,
    pat,
    ebitda: series(d.ebitda, n),
    cfo: series(d.cfo, n),
    debt: series(d.debt, n),
    netWorth: series(d.netWorth, n),
    nii: series(d.nii, n),
    nim: series(d.nim, n),
    gnpa: series(d.gnpa, n),
    nnpa: series(d.nnpa, n),
  };

  const m = d.mix as Record<string, unknown> | undefined;
  if (m && Array.isArray(m.items)) {
    const items: FinMixItem[] = [];
    for (const it of m.items) {
      const o = (it ?? {}) as Record<string, unknown>;
      const shares = series(o.shares, n);
      if (typeof o.label === "string" && o.label.trim() && shares)
        items.push({ label: o.label.trim(), shares });
    }
    if (items.length >= 2)
      out.mix = { basis: typeof m.basis === "string" && m.basis.trim() ? m.basis.trim() : "Segment", items };
  }

  const c = d.customers as Record<string, unknown> | undefined;
  if (c) {
    const top5 = series(c.top5, n);
    const top10 = series(c.top10, n);
    if (top5 || top10) out.customers = { top5, top10 };
  }
  return out;
}

const FACTOR_KEYS: RiskFactorKey[] = [
  "profitability",
  "debt",
  "valuation",
  "cashflow",
  "ofsAndPromoter",
  "litigation",
  "concentration",
  "useOfProceeds",
];

function cleanFactorScores(raw: unknown): RiskFactorScores {
  if (!raw || typeof raw !== "object") return {};
  const values = raw as Record<string, unknown>;
  const out: RiskFactorScores = {};
  for (const key of FACTOR_KEYS) {
    const rawValue = values[key];
    if (rawValue === null || rawValue === undefined || rawValue === "") continue;
    if (typeof rawValue !== "number" && typeof rawValue !== "string") continue;
    const value = Number(rawValue);
    if (Number.isFinite(value)) out[key] = Math.max(0, Math.min(10, Math.round(value)));
  }
  return out;
}

export async function getReview(slug: string): Promise<IpoReview | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  try {
    const mod = await import(`@/data/reviews/${slug}.json`);
    const d = (mod.default ?? mod) as Record<string, unknown>;
    const review = clean(d.review);
    const rhpUrl = typeof d.rhpUrl === "string" ? d.rhpUrl.trim() : "";
    if (review.length === 0) return null;
    const safeUrl = rhpUrl.startsWith("https://") || rhpUrl.startsWith("/rhp/") ? rhpUrl : "";
    const score = Number(d.riskScore);
    return {
      rhpUrl: safeUrl,
      reviewDate: typeof d.reviewDate === "string" ? d.reviewDate : "",
      riskScore: Number.isFinite(score) ? Math.min(100, Math.max(0, Math.round(score))) : 50,
      riskReasons: clean(d.riskReasons),
      factorScores: cleanFactorScores(d.factorScores),
      review,
      financials: cleanFinancials(d.financials),
    };
  } catch {
    return null;
  }
}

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

export const FACTOR_KEYS = [
  "profitability",
  "debt",
  "valuation",
  "cashflow",
  "ofsAndPromoter",
  "litigation",
  "concentration",
  "useOfProceeds",
] as const;
export type FactorKey = (typeof FACTOR_KEYS)[number];
/** Har factor 0 (bahut kam risk) se 10 (bahut zyada risk) */
export type FactorScores = Record<FactorKey, number>;
/** rhp = review file me diya hua, financials = RHP ke financial numbers se nikala, estimated = risk score se andaza */
export type FactorSource = "rhp" | "financials" | "estimated";

export interface IpoReview {
  rhpUrl: string;
  reviewDate: string;
  riskScore: number; // 0 (green) se 100 (red)
  riskReasons: string[];
  review: string[]; // har item ek paragraph
  financials: Financials | null;
  factorScores: FactorScores; // hamesha milta hai (har IPO ke liye graph dikhe)
  factorSource: FactorSource;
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


/* ------------------------------ factor scores ------------------------------ */

const clamp10 = (n: number) => Math.min(10, Math.max(0, Math.round(n)));

/** Review file me factorScores ho to wahi lete hain (galat/missing factor chhod dete hain) */
function cleanFactors(raw: unknown): Partial<FactorScores> {
  const out: Partial<FactorScores> = {};
  if (!raw || typeof raw !== "object") return out;
  const o = raw as Record<string, unknown>;
  for (const k of FACTOR_KEYS) {
    const v = typeof o[k] === "string" ? Number(o[k]) : o[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = clamp10(v);
  }
  return out;
}

/** Financial numbers se jitne factor nikal sakte hain (baaki chhod dete hain) */
function factorsFromFinancials(f: Financials | null): Partial<FactorScores> {
  const out: Partial<FactorScores> = {};
  if (!f) return out;
  const n = f.periods.length;
  let i = -1;
  for (let k = n - 1; k >= 0; k--) {
    if (!f.periods[k].stub && f.revenue[k] !== null && f.pat[k] !== null) {
      i = k;
      break;
    }
  }
  if (i < 0) i = n - 1;
  const rev = f.revenue[i];
  const pat = f.pat[i];

  if (rev !== null && pat !== null && rev > 0) {
    const margin = (pat / rev) * 100;
    let sc = margin < 0 ? 9 : margin < 3 ? 7 : margin < 6 ? 6 : margin < 10 ? 4 : margin < 15 ? 3 : 2;
    // pichhle poore saal se profit gira ho to risk thoda badhao
    const prev = f.pat.slice(0, i).reverse().find((x) => x !== null);
    if (prev !== undefined && prev !== null && pat < prev) sc += 1;
    out.profitability = clamp10(sc);
  }

  if (f.kind === "bank_nbfc") {
    const g = f.gnpa?.[i] ?? f.nnpa?.[i] ?? null;
    if (g !== null) out.debt = clamp10(g > 5 ? 8 : g > 3 ? 6 : g > 1.5 ? 4 : 2);
  } else {
    const d = f.debt?.[i] ?? null;
    const nw = f.netWorth?.[i] ?? null;
    if (d !== null && nw !== null && nw > 0) {
      const r = d / nw;
      out.debt = clamp10(r > 2 ? 9 : r > 1.2 ? 7 : r > 0.7 ? 5 : r > 0.3 ? 3 : 2);
    }
  }

  const cfo = f.cfo?.[i] ?? null;
  if (cfo !== null) {
    let sc: number;
    if (cfo < 0) sc = 9;
    else if (pat === null || pat <= 0) sc = 6;
    else {
      const r = cfo / pat;
      sc = r < 0.4 ? 7 : r < 0.8 ? 5 : r < 1.1 ? 3 : 2;
    }
    out.cashflow = clamp10(sc);
  }

  const top10 = f.customers?.top10?.[i] ?? null;
  const top5 = f.customers?.top5?.[i] ?? null;
  if (top10 !== null) out.concentration = clamp10(top10 >= 80 ? 9 : top10 >= 60 ? 7 : top10 >= 40 ? 5 : top10 >= 25 ? 3 : 2);
  else if (top5 !== null) out.concentration = clamp10(top5 >= 60 ? 9 : top5 >= 40 ? 7 : top5 >= 25 ? 5 : 3);

  return out;
}

/** Kuch bhi na mile to risk score + review ke shabdon se andaza */
const HINTS: Record<FactorKey, { up: RegExp; down: RegExp }> = {
  profitability: {
    up: /\bloss(es)?\b|negative (profit|margin)|thin margin|declin\w* (in )?(profit|margin)/,
    down: /strong (profit|margin)|healthy margin|profit\w* (grew|rose|increased)/,
  },
  debt: {
    up: /high debt|heavy debt|borrowing|leverage|debt.{0,20}(rise|increase|high)/,
    down: /low debt|debt[- ]free|negligible debt|no debt/,
  },
  valuation: {
    up: /expensive|high valuation|stretched|rich valuation|premium valuation/,
    down: /reasonabl|attractive valuation|discount to peers|cheap/,
  },
  cashflow: {
    up: /negative (operating )?cash|cash flow.{0,20}negative|working capital (pressure|stress)/,
    down: /positive (operating )?cash|strong cash/,
  },
  ofsAndPromoter: {
    up: /offer for sale|\bofs\b|promoter.{0,30}(sell|exit|stake sale)/,
    down: /fresh issue only|entirely fresh|no ofs/,
  },
  litigation: {
    up: /litigation|legal case|proceeding|tax dispute|\bcases?\b/,
    down: /no (material )?litigation/,
  },
  concentration: {
    up: /top (5|five|10|ten) customers|customer concentration|depend\w* (heavily )?on|single (customer|supplier|product)/,
    down: /diversified/,
  },
  useOfProceeds: {
    up: /general corporate|repay|prepay|working capital/,
    down: /capex|capacity expansion|new plant/,
  },
};

function estimateFactor(k: FactorKey, riskScore: number, text: string): number {
  let sc = Math.round(riskScore / 10);
  if (HINTS[k].up.test(text)) sc += 1;
  if (HINTS[k].down.test(text)) sc -= 1;
  return clamp10(sc);
}

/**
 * Factor scores hamesha bante hain, taaki har IPO review me graph dikhe:
 * 1) review file ka factorScores  2) RHP ke financial numbers  3) risk score se andaza
 */
function buildFactors(
  rawFactors: unknown,
  fin: Financials | null,
  riskScore: number,
  riskReasons: string[],
  review: string[],
): { scores: FactorScores; source: FactorSource } {
  const given = cleanFactors(rawFactors);
  const fromFin = factorsFromFinancials(fin);
  const text = [...riskReasons, ...review].join(" ").toLowerCase();
  const scores = {} as FactorScores;
  let usedFin = false;
  let usedGiven = false;
  for (const k of FACTOR_KEYS) {
    if (given[k] !== undefined) {
      scores[k] = given[k] as number;
      usedGiven = true;
    } else if (fromFin[k] !== undefined) {
      scores[k] = fromFin[k] as number;
      usedFin = true;
    } else scores[k] = estimateFactor(k, riskScore, text);
  }
  return { scores, source: usedGiven ? "rhp" : usedFin ? "financials" : "estimated" };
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
    const riskScore = Number.isFinite(score) ? Math.min(100, Math.max(0, Math.round(score))) : 50;
    const riskReasons = clean(d.riskReasons);
    const financials = cleanFinancials(d.financials);
    const factors = buildFactors(d.factorScores, financials, riskScore, riskReasons, review);
    return {
      rhpUrl: safeUrl,
      reviewDate: typeof d.reviewDate === "string" ? d.reviewDate : "",
      riskScore,
      riskReasons,
      review,
      financials,
      factorScores: factors.scores,
      factorSource: factors.source,
    };
  } catch {
    return null;
  }
}

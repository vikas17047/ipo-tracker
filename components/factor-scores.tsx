import type { FactorKey, FactorScores, FactorSource } from "@/lib/reviews";

const LABELS: Record<FactorKey, { name: string; hint: string }> = {
  profitability: { name: "Profitability", hint: "Profit aur margin kitne kamzor/majboot hain" },
  debt: { name: "Debt", hint: "Company par karz ka bojh" },
  valuation: { name: "Valuation", hint: "Issue price kitna mehnga hai" },
  cashflow: { name: "Cash flow", hint: "Operations se asli cash aa raha hai ya nahi" },
  ofsAndPromoter: { name: "OFS & promoter selling", hint: "Promoter kitna hissa bech rahe hain" },
  litigation: { name: "Litigation", hint: "Court case aur legal dispute" },
  concentration: { name: "Customer concentration", hint: "Few customers par dependence" },
  useOfProceeds: { name: "Use of proceeds", hint: "IPO ka paisa kahan lagega" },
};

// Tailwind ke liye class names poore likhe hain (dynamic naam banane se style nahi aati)
function levelOf(score: number) {
  if (score <= 3)
    return { label: "Low", bar: "bg-emerald-500", pill: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  if (score <= 6)
    return { label: "Medium", bar: "bg-amber-400", pill: "bg-amber-50 text-amber-700 border-amber-200" };
  return { label: "High", bar: "bg-rose-500", pill: "bg-rose-50 text-rose-700 border-rose-200" };
}

const SOURCE_NOTE: Record<FactorSource, string> = {
  rhp: "Scores RHP ke text se nikaale gaye hain.",
  financials: "Ye scores RHP ke financial numbers (profit, debt, cash flow) se nikaale gaye hain.",
  estimated: "Is IPO ke liye detailed factor data nahi mila, isliye scores overall risk score se andaza lagakar bane hain.",
};

export function FactorScoresChart({
  scores,
  source,
}: {
  scores: FactorScores;
  source: FactorSource;
}) {
  const rows = (Object.keys(LABELS) as FactorKey[])
    .map((k) => ({ key: k, score: scores[k], ...LABELS[k] }))
    .sort((a, b) => b.score - a.score);
  const avg = rows.reduce((t, r) => t + r.score, 0) / rows.length;

  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 mt-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-bold text-slate-900">Factor scores</p>
          <p className="text-xs text-slate-500 mt-0.5">0 = bahut kam risk · 10 = bahut zyada risk</p>
        </div>
        <div className="shrink-0 rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-center">
          <p className="text-[10px] leading-none text-slate-500">Average</p>
          <p className="text-base font-extrabold leading-tight mt-1 text-slate-900">{avg.toFixed(1)}</p>
        </div>
      </div>

      <ul className="mt-4 space-y-3.5" aria-label="Risk factor scores">
        {rows.map((r) => {
          const lv = levelOf(r.score);
          return (
            <li key={r.key}>
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold text-slate-800 min-w-0 truncate">{r.name}</p>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold ${lv.pill}`}
                >
                  {r.score}/10 · {lv.label}
                </span>
              </div>
              <div
                className="mt-1.5 h-2.5 rounded-full bg-slate-200 overflow-hidden"
                role="img"
                aria-label={`${r.name}: ${r.score} out of 10, ${lv.label} risk`}
              >
                <div
                  className={`h-full rounded-full ${lv.bar}`}
                  style={{ width: `${Math.max(4, r.score * 10)}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">{r.hint}</p>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-4 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Low (0–3)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Medium (4–6)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> High (7–10)
        </span>
      </div>
      <p className="text-[11px] text-slate-500 mt-2 leading-4">{SOURCE_NOTE[source]}</p>
    </div>
  );
}

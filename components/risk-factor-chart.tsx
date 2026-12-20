import type { RiskFactorScores } from "@/lib/reviews";

const FACTORS: Array<{ key: keyof RiskFactorScores; label: string }> = [
  { key: "profitability", label: "Profitability" },
  { key: "debt", label: "Debt" },
  { key: "valuation", label: "Valuation" },
  { key: "cashflow", label: "Cash flow" },
  { key: "ofsAndPromoter", label: "OFS & promoter" },
  { key: "litigation", label: "Litigation" },
  { key: "concentration", label: "Customer concentration" },
  { key: "useOfProceeds", label: "Use of proceeds" },
];

export function RiskFactorChart({ scores }: { scores: RiskFactorScores }) {
  const available = FACTORS.filter((factor) => scores[factor.key] !== undefined);
  if (available.length === 0) {
    return (
      <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-sm text-slate-500">
        RHP factor-score data is not available for this review.
      </p>
    );
  }

  return (
    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4" aria-labelledby="factor-chart-title">
      <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
        <div>
          <h3 id="factor-chart-title" className="text-base font-bold text-slate-900">
            RHP risk factor scores
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">Individual factors · score from 0 (lower) to 10 (higher risk)</p>
        </div>
        <span className="text-[11px] text-slate-400">Based on RHP review</span>
      </div>

      <div className="space-y-3">
        {available.map(({ key, label }) => {
          const score = scores[key] as number;
          const tone = score >= 7 ? "bg-rose-500" : score >= 4 ? "bg-amber-400" : "bg-emerald-500";
          const textTone = score >= 7 ? "text-rose-700" : score >= 4 ? "text-amber-700" : "text-emerald-700";
          return (
            <div key={key} className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-x-3 gap-y-1">
              <span className="text-xs font-medium text-slate-700">{label}</span>
              <span className={`text-right text-xs font-bold tabular-nums ${textTone}`}>{score}/10</span>
              <div
                className="col-span-2 h-2 overflow-hidden rounded-full bg-slate-100"
                role="img"
                aria-label={`${label}: ${score} out of 10 risk`}
              >
                <div className={`h-full rounded-full transition-[width] duration-500 ${tone}`} style={{ width: `${score * 10}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

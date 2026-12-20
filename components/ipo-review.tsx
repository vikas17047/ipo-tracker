import type { IpoReview } from "@/lib/reviews";
import { RiskMeter } from "@/components/risk-meter";
import { FactorScoresChart } from "@/components/factor-scores";
import { FinancialCharts } from "@/components/financial-charts";

export function FinancialPending() {
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
      <p className="text-sm font-semibold text-slate-700">Financial charts</p>
      <p className="text-[13px] text-slate-500 mt-0.5">
        Is IPO ke financial charts RHP se ban rahe hain, thodi der baad yahan dikhenge.
      </p>
    </div>
  );
}

export function IpoReviewSection({ name, review }: { name: string; review: IpoReview }) {
  return (
    <section className="mt-6" aria-labelledby="review-h">
      <h2 id="review-h" className="text-xl font-bold text-slate-900 mb-3">
        {name} IPO Review
      </h2>
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <p className="text-sm text-slate-500">
            Based on the RHP and financials{review.reviewDate ? ` · ${review.reviewDate}` : ""}
          </p>
          {review.rhpUrl && (
            <a
              href={review.rhpUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-emerald-600 text-white text-sm font-semibold px-4 py-2"
            >
              View RHP document
            </a>
          )}
        </div>

        <div className="space-y-4">
          {review.review.map((p, i) => (
            <p key={i} className="text-base leading-7 text-slate-700">
              {p}
            </p>
          ))}
        </div>

        <RiskMeter score={review.riskScore} reasons={review.riskReasons} />

        {/* Risk meter ke neeche: factor scores ka graph (har IPO ke liye) */}
        <FactorScoresChart scores={review.factorScores} source={review.factorSource} />

        {review.financials ? <FinancialCharts data={review.financials} /> : <FinancialPending />}

        <p className="text-sm text-slate-400 mt-4">
          This review is for information only and is not investment advice. Read the RHP and do your
          own research before making any investment decision.
        </p>
      </div>
    </section>
  );
}

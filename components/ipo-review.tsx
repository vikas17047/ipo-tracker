import type { IpoReview } from "@/lib/reviews";
import { RiskMeter } from "@/components/risk-meter";

export function IpoReviewSection({ name, review }: { name: string; review: IpoReview }) {
  return (
    <section className="mt-6" aria-labelledby="review-h">
      <h2 id="review-h" className="text-base font-bold text-slate-900 mb-2">
        {name} IPO Review
      </h2>
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="text-[11px] text-slate-500">
            RHP aur financials par based{review.reviewDate ? ` · ${review.reviewDate}` : ""}
          </p>
          <a
            href={review.rhpUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-emerald-600 text-white text-xs font-semibold px-3.5 py-1.5"
          >
            RHP document dekhein
          </a>
        </div>

        <div className="space-y-3">
          {review.review.map((p, i) => (
            <p key={i} className="text-[13px] leading-relaxed text-slate-700">
              {p}
            </p>
          ))}
        </div>

        <RiskMeter score={review.riskScore} reasons={review.riskReasons} />

        <p className="text-[11px] text-slate-400 mt-3">
          Ye review sirf jaankari ke liye hai, investment salah nahi. RHP padhkar aur apni research
          karke hi nivesh ka faisla lein.
        </p>
      </div>
    </section>
  );
}

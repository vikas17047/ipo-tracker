const LEVELS = [
  { max: 30, label: "Low risk", color: "text-emerald-600" },
  { max: 55, label: "Moderate risk", color: "text-yellow-600" },
  { max: 75, label: "Elevated risk", color: "text-orange-600" },
  { max: 100, label: "High risk", color: "text-red-600" },
];

export function RiskMeter({ score, reasons }: { score: number; reasons: string[] }) {
  const level = LEVELS.find((l) => score <= l.max) ?? LEVELS[3];
  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 mt-4">
      <div className="flex items-end justify-between">
        <p className="text-base font-bold text-slate-900">Risk meter</p>
        <p className={`text-base font-extrabold ${level.color}`}>
          {level.label} · {score}/100
        </p>
      </div>

      <div className="relative mt-4 mb-1">
        <div className="h-3 rounded-full bg-gradient-to-r from-emerald-500 via-yellow-400 to-red-600" />
        <div
          className="absolute -top-1 w-1.5 h-5 rounded bg-slate-900 border border-white"
          style={{ left: `calc(${score}% - 3px)` }}
        />
      </div>
      <div className="flex justify-between text-xs text-slate-500">
        <span>Green (low risk)</span>
        <span>Red (high risk)</span>
      </div>

      {reasons.length > 0 && (
        <ul className="mt-3 space-y-2 text-base leading-7 text-slate-700 list-disc pl-5">
          {reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

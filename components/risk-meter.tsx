const LEVELS = [
  { from: 0, max: 30, label: "Low risk", color: "#10b981", text: "text-emerald-600" },
  { from: 30, max: 55, label: "Moderate risk", color: "#eab308", text: "text-yellow-600" },
  { from: 55, max: 75, label: "Elevated risk", color: "#f97316", text: "text-orange-600" },
  { from: 75, max: 100, label: "High risk", color: "#dc2626", text: "text-red-600" },
];

const CX = 130;
const CY = 125;
const R = 100;
const W = 18;

function pt(score: number, r: number) {
  const a = (score * 1.8 * Math.PI) / 180;
  return { x: CX - r * Math.cos(a), y: CY - r * Math.sin(a) };
}

function arc(from: number, to: number) {
  const a = pt(from, R);
  const b = pt(to, R);
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${R} ${R} 0 0 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

const TICKS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const LABELS = [0, 20, 40, 60, 80, 100];

export function RiskMeter({ score, reasons }: { score: number; reasons: string[] }) {
  const level = LEVELS.find((l) => score <= l.max) ?? LEVELS[3];
  const angle = score * 1.8 - 90;

  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 mt-4">
      <p className="text-base font-bold text-slate-900">Risk meter</p>

      <div className="mx-auto mt-2 max-w-[320px]">
        <svg
          viewBox="0 0 260 160"
          className="w-full h-auto"
          role="img"
          aria-label={`Risk meter: ${score} out of 100, ${level.label}`}
        >
          {LEVELS.map((l) => (
            <path
              key={l.label}
              d={arc(l.from + 0.6, l.max - 0.6)}
              fill="none"
              stroke={l.color}
              strokeWidth={W}
              strokeLinecap="butt"
            />
          ))}

          {TICKS.map((t) => {
            const major = t % 20 === 0;
            const a = pt(t, R - W / 2 - 3);
            const b = pt(t, R - W / 2 - (major ? 11 : 7));
            return (
              <line
                key={t}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#94a3b8"
                strokeWidth={major ? 1.6 : 1}
              />
            );
          })}
          {LABELS.map((t) => {
            const p = pt(t, R - W / 2 - 22);
            return (
              <text
                key={t}
                x={p.x}
                y={p.y + 3.5}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="#64748b"
              >
                {t}
              </text>
            );
          })}

          <g transform={`translate(${CX} ${CY})`}>
            <g
              className="risk-needle"
              style={{ ["--needle-angle" as string]: `${angle}deg`, transform: `rotate(${angle}deg)` }}
            >
              <polygon points="-4.5,0 4.5,0 0,-78" fill="#0f172a" />
              <line x1="0" y1="0" x2="0" y2="14" stroke="#0f172a" strokeWidth="4" strokeLinecap="round" />
            </g>
            <circle r="9" fill="#0f172a" />
            <circle r="3.5" fill="#f8fafc" />
          </g>
        </svg>

        <div className="-mt-1 text-center">
          <p className="text-4xl font-extrabold leading-none text-slate-900">
            {score}
            <span className="text-base font-semibold text-slate-400"> / 100</span>
          </p>
          <p className={`mt-1 text-base font-extrabold ${level.text}`}>{level.label}</p>
        </div>
      </div>

      {reasons.length > 0 && (
        <ul className="mt-4 space-y-2 text-base leading-7 text-slate-700 list-disc pl-5">
          {reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

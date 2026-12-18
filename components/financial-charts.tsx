import type { Financials, FinPeriod } from "@/lib/reviews";

/**
 * RHP ke restated financials se 5 chart (pure SVG, koi library nahi, server component).
 * Amounts Rs crore me. Part-year (6M/9M) bars dashed + "part-year" tag ke saath.
 */

type Vals = Array<number | null>;
interface Series {
  name: string;
  color: string;
  values: Vals;
}

const C = {
  revenue: "#3b82f6",
  pat: "#10b981",
  ebitda: "#6366f1",
  cfo: "#0ea5e9",
  debt: "#f59e0b",
  net: "#10b981",
  loss: "#ef4444",
  grid: "#e2e8f0",
  axis: "#94a3b8",
  text: "#475569",
};
const MIX_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#14b8a6", "#64748b"];

function fmt(n: number): string {
  const a = Math.abs(n);
  const s = a.toLocaleString("en-IN", { maximumFractionDigits: a >= 100 ? 0 : 1 });
  return n < 0 ? `-${s}` : s;
}
const pct = (n: number) => `${n.toFixed(1)}%`;

function nums(v: Vals): number[] {
  return v.filter((x): x is number => x !== null);
}

/** Sirf poore saal (stub nahi) wale points ka CAGR */
function cagr(v: Vals, periods: FinPeriod[]): number | null {
  const idx = periods.map((p, i) => i).filter((i) => !periods[i].stub && v[i] !== null);
  if (idx.length < 2) return null;
  const a = v[idx[0]] as number;
  const b = v[idx[idx.length - 1]] as number;
  const years = idx[idx.length - 1] - idx[0];
  if (a <= 0 || b <= 0 || years <= 0) return null;
  return (Math.pow(b / a, 1 / years) - 1) * 100;
}

function ratio(a: Vals, b: Vals): Vals {
  return a.map((x, i) => (x !== null && b[i] !== null && (b[i] as number) !== 0 ? (x / (b[i] as number)) * 100 : null));
}

/* ------------------------------ building blocks ------------------------------ */

function Card({
  title,
  sub,
  badge,
  children,
  note,
}: {
  title: string;
  sub?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold text-slate-900">{title}</h3>
          {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
        </div>
        {badge}
      </div>
      <div className="mt-3">{children}</div>
      {note && <p className="text-xs text-slate-600 mt-3 leading-5">{note}</p>}
    </div>
  );
}

function Legend({ items }: { items: Array<{ name: string; color: string }> }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 mb-1.5">
      {items.map((i) => (
        <span key={i.name} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.name}
        </span>
      ))}
    </div>
  );
}

function Badge({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className={`shrink-0 rounded-xl px-2.5 py-1.5 text-center ${tone}`}>
      <p className="text-[10px] leading-none opacity-80">{label}</p>
      <p className="text-sm font-extrabold leading-tight mt-1">{value}</p>
    </div>
  );
}

function PeriodLabels({
  periods,
  slotX,
  y,
  small,
}: {
  periods: FinPeriod[];
  slotX: (i: number) => number;
  y: number;
  small?: boolean;
}) {
  return (
    <>
      {periods.map((p, i) => (
        <g key={p.label + i}>
          <text x={slotX(i)} y={y} textAnchor="middle" fontSize={small ? 8.5 : 10.5} fontWeight="600" fill={C.text}>
            {p.label}
          </text>
          {p.stub && (
            <text x={slotX(i)} y={y + 11} textAnchor="middle" fontSize={small ? 7.5 : 8.5} fill="#b45309">
              part-year
            </text>
          )}
        </g>
      ))}
    </>
  );
}

/* --------------------------------- bar chart --------------------------------- */

function BarsChart({
  periods,
  series,
  width = 340,
  height = 190,
  label,
}: {
  periods: FinPeriod[];
  series: Series[];
  width?: number;
  height?: number;
  label: string;
}) {
  const padT = 20;
  const padB = 34;
  const padX = 6;
  const all = series.flatMap((s) => nums(s.values));
  const maxV = Math.max(0, ...all);
  const minV = Math.min(0, ...all);
  const hi = maxV > 0 ? maxV * 1.12 : 1;
  const lo = minV < 0 ? minV - Math.max(Math.abs(minV) * 0.3, maxV * 0.1) : 0;
  const plotH = height - padT - padB;
  const y = (v: number) => padT + ((hi - v) / (hi - lo)) * plotH;
  const y0 = y(0);
  const n = periods.length;
  const slot = (width - padX * 2) / n;
  const slotX = (i: number) => padX + slot * (i + 0.5);
  const groupW = Math.min(slot * 0.78, series.length * 34);
  const bw = groupW / series.length;
  const fs = width < 250 ? 9.5 : 10;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label={label}>
      <line x1={padX} x2={width - padX} y1={y0} y2={y0} stroke={C.axis} strokeWidth="1" />
      {periods.map((p, i) =>
        series.map((s, k) => {
          const v = s.values[i];
          if (v === null || v === undefined) return null;
          const x = slotX(i) - groupW / 2 + bw * k + (bw > 30 ? 3 : 1.5);
          const w = bw - (bw > 30 ? 6 : 3);
          const top = v >= 0 ? y(v) : y0;
          const h = Math.max(1.5, Math.abs(y(v) - y0));
          const color = v < 0 ? C.loss : s.color;
          return (
            <g key={`${i}-${k}`}>
              <rect
                x={x}
                y={top}
                width={w}
                height={h}
                rx="2"
                fill={color}
                fillOpacity={p.stub ? 0.28 : 0.95}
                stroke={p.stub ? color : "none"}
                strokeWidth={p.stub ? 1.5 : 0}
                strokeDasharray={p.stub ? "3 2" : undefined}
              />
              <text
                x={x + w / 2}
                y={v >= 0 ? top - 4 : top + h + 11}
                textAnchor="middle"
                fontSize={fs}
                fontWeight="600"
                fill={v < 0 ? "#b91c1c" : "#334155"}
              >
                {fmt(v)}
              </text>
            </g>
          );
        }),
      )}
      <PeriodLabels periods={periods} slotX={slotX} y={height - padB + 15} small={width < 250} />
    </svg>
  );
}

/* --------------------------------- line chart -------------------------------- */

function LinesChart({
  periods,
  series,
  width = 340,
  height = 190,
  label,
}: {
  periods: FinPeriod[];
  series: Series[];
  width?: number;
  height?: number;
  label: string;
}) {
  const padT = 22;
  const padB = 34;
  const padX = 22;
  const all = series.flatMap((s) => nums(s.values));
  const maxV = Math.max(0, ...all);
  const minV = Math.min(0, ...all);
  const hi = maxV > 0 ? maxV * 1.25 : 1;
  const lo = minV < 0 ? minV * 1.4 : 0;
  const plotH = height - padT - padB;
  const y = (v: number) => padT + ((hi - v) / (hi - lo)) * plotH;
  const n = periods.length;
  const slot = (width - padX * 2) / n;
  const slotX = (i: number) => padX + slot * (i + 0.5);
  const fs = width < 250 ? 9.5 : 10;
  const ticks = [0, 0.5, 1].map((f) => lo + (hi - lo) * f);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label={label}>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={padX - 6} x2={width - padX + 6} y1={y(t)} y2={y(t)} stroke={C.grid} strokeWidth="1" />
        </g>
      ))}
      {series.map((s, k) => {
        const segs: React.ReactNode[] = [];
        let prev = -1;
        s.values.forEach((v, i) => {
          if (v === null) return;
          if (prev >= 0)
            segs.push(
              <line
                key={`l-${k}-${i}`}
                x1={slotX(prev)}
                y1={y(s.values[prev] as number)}
                x2={slotX(i)}
                y2={y(v)}
                stroke={s.color}
                strokeWidth="2.2"
                strokeDasharray={periods[i].stub ? "4 3" : undefined}
              />,
            );
          prev = i;
        });
        return <g key={s.name}>{segs}</g>;
      })}
      {series.map((s, k) =>
        s.values.map((v, i) => {
          if (v === null) return null;
          const others = series.filter((_, j) => j !== k).map((o) => o.values[i]);
          const isLower = others.some((o) => o !== null && (o as number) > v);
          return (
            <g key={`p-${k}-${i}`}>
              <circle
                cx={slotX(i)}
                cy={y(v)}
                r="3.6"
                fill={periods[i].stub ? "#fff" : s.color}
                stroke={s.color}
                strokeWidth="2"
              />
              <text
                x={slotX(i)}
                y={isLower ? y(v) + 15 : y(v) - 8}
                textAnchor="middle"
                fontSize={fs}
                fontWeight="700"
                fill={s.color}
              >
                {pct(v)}
              </text>
            </g>
          );
        }),
      )}
      <PeriodLabels periods={periods} slotX={slotX} y={height - padB + 15} small={width < 250} />
    </svg>
  );
}

/* ----------------------------------- charts ---------------------------------- */

function RevenuePat({ f }: { f: Financials }) {
  const rc = cagr(f.revenue, f.periods);
  const pc = cagr(f.pat, f.periods);
  const fy = f.periods.filter((p) => !p.stub);
  return (
    <Card
      title="Revenue vs PAT"
      sub="₹ crore · scale and earning power"
      note={
        <>
          {rc !== null && pc !== null && fy.length >= 2 ? (
            <>
              {fy[0].label}→{fy[fy.length - 1].label} growth (per year): revenue {pct(rc)}, PAT {pct(pc)}.{" "}
            </>
          ) : null}
          Two separate scales so the smaller PAT bars stay readable. If PAT jumps while revenue is flat, check
          other income and one-time gains in the RHP.
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="text-xs font-semibold mb-1" style={{ color: C.revenue }}>
            Revenue from operations
          </p>
          <BarsChart
            periods={f.periods}
            series={[{ name: "Revenue", color: C.revenue, values: f.revenue }]}
            width={180}
            height={170}
            label="Revenue by year"
          />
        </div>
        <div>
          <p className="text-xs font-semibold mb-1" style={{ color: C.pat }}>
            Profit after tax (PAT)
          </p>
          <BarsChart
            periods={f.periods}
            series={[{ name: "PAT", color: C.pat, values: f.pat }]}
            width={180}
            height={170}
            label="PAT by year"
          />
        </div>
      </div>
    </Card>
  );
}

function Margins({ f }: { f: Financials }) {
  const net = ratio(f.pat, f.revenue);
  const isBank = f.kind === "bank_nbfc";
  const first = isBank ? f.nim : f.ebitda ? ratio(f.ebitda, f.revenue) : undefined;
  if (!first || nums(first).length < 2) return null;
  const firstName = isBank ? "NIM (%)" : "EBITDA margin (%)";
  const fy = f.periods.map((p, i) => i).filter((i) => !f.periods[i].stub);
  const a = fy[0];
  const b = fy[fy.length - 1];
  const delta =
    fy.length >= 2 && first[a] !== null && first[b] !== null ? (first[b] as number) - (first[a] as number) : null;
  return (
    <Card
      title={isBank ? "NIM and net margin trend" : "Operating margin and net margin"}
      sub="Profitability quality · % of revenue"
      note={
        <>
          {delta !== null && (
            <>
              {isBank ? "NIM" : "EBITDA margin"} moved {delta >= 0 ? "up" : "down"} by {Math.abs(delta).toFixed(1)}{" "}
              percentage points between {f.periods[a].label} and {f.periods[b].label}.{" "}
            </>
          )}
          Rising lines usually point to pricing power or cost control; falling lines to competition or cost pressure.
        </>
      }
    >
      <Legend
        items={[
          { name: firstName, color: C.ebitda },
          { name: "Net (PAT) margin (%)", color: C.pat },
        ]}
      />
      <LinesChart
        periods={f.periods}
        series={[
          { name: firstName, color: C.ebitda, values: first },
          { name: "Net margin", color: C.pat, values: net },
        ]}
        label="Margin trend"
      />
    </Card>
  );
}

function CashTest({ f }: { f: Financials }) {
  if (!f.cfo || nums(f.cfo).length < 2) return null;
  const fullIdx = f.periods.map((p, i) => i).filter((i) => !f.periods[i].stub && f.cfo![i] !== null && f.pat[i] !== null);
  const weak = fullIdx.filter((i) => (f.cfo![i] as number) < (f.pat[i] as number)).length;
  const neg = fullIdx.filter((i) => (f.cfo![i] as number) < 0).length;
  const warn = fullIdx.length > 0 && (weak >= Math.ceil(fullIdx.length / 2) || neg > 0);
  return (
    <Card
      title="Profit (PAT) vs operating cash flow (CFO)"
      sub="₹ crore · the real cash test"
      badge={
        fullIdx.length > 0 ? (
          <Badge
            label="CFO below PAT"
            value={`${weak} of ${fullIdx.length} yrs`}
            tone={warn ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}
          />
        ) : undefined
      }
      note={
        <>
          {neg > 0 && <>Operating cash flow was negative in {neg} full year{neg > 1 ? "s" : ""} (red bars). </>}
          Profit on paper is not the same as cash in the bank. If PAT stays positive but CFO stays low or negative,
          cash is often stuck in receivables or inventory.
          {f.kind === "bank_nbfc" && " For banks and NBFCs, CFO is usually negative while the loan book is growing, so read it with care."}
        </>
      }
    >
      <Legend
        items={[
          { name: "PAT", color: C.pat },
          { name: "Operating cash flow", color: C.cfo },
        ]}
      />
      <BarsChart
        periods={f.periods}
        series={[
          { name: "PAT", color: C.pat, values: f.pat },
          { name: "CFO", color: C.cfo, values: f.cfo },
        ]}
        label="PAT versus operating cash flow"
      />
    </Card>
  );
}

function DebtEquity({ f }: { f: Financials }) {
  if (!f.debt || !f.netWorth || nums(f.debt).length < 2) return null;
  let li = -1;
  for (let i = f.periods.length - 1; i >= 0; i--) {
    if (f.debt[i] !== null && f.netWorth[i] !== null) {
      li = i;
      break;
    }
  }
  const de = li >= 0 && (f.netWorth[li] as number) > 0 ? (f.debt[li] as number) / (f.netWorth[li] as number) : null;
  const tone =
    de === null ? "bg-slate-100 text-slate-700" : de <= 1 ? "bg-emerald-50 text-emerald-800" : de <= 2 ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-800";
  return (
    <Card
      title="Total debt vs net worth"
      sub="₹ crore · balance sheet safety"
      badge={de !== null ? <Badge label={`Debt / equity · ${f.periods[li].label}`} value={`${de.toFixed(2)}x`} tone={tone} /> : undefined}
      note="Equity growing while debt stays flat or falls usually means a stronger base. Debt rising fast raises the interest burden."
    >
      <Legend
        items={[
          { name: "Total borrowings", color: C.debt },
          { name: "Net worth", color: C.net },
        ]}
      />
      <BarsChart
        periods={f.periods}
        series={[
          { name: "Debt", color: C.debt, values: f.debt },
          { name: "Net worth", color: C.net, values: f.netWorth },
        ]}
        label="Total debt versus net worth"
      />
    </Card>
  );
}

function BankQuality({ f }: { f: Financials }) {
  const hasNii = f.nii && nums(f.nii).length >= 2;
  const hasNpa = f.gnpa && nums(f.gnpa).length >= 2;
  if (!hasNii && !hasNpa) return null;
  return (
    <Card
      title="NII and asset quality"
      sub="Net interest income (₹ crore) · GNPA / NNPA (%)"
      note="Lower GNPA and NNPA mean fewer bad loans. A rise here is worth reading in the RHP risk factors."
    >
      <div className="grid grid-cols-2 gap-3">
        {hasNii && (
          <div>
            <p className="text-xs font-semibold mb-1" style={{ color: C.revenue }}>
              Net interest income
            </p>
            <BarsChart
              periods={f.periods}
              series={[{ name: "NII", color: C.revenue, values: f.nii! }]}
              width={180}
              height={170}
              label="Net interest income"
            />
          </div>
        )}
        {hasNpa && (
          <div>
            <p className="text-xs font-semibold mb-1 text-slate-700">
              <span style={{ color: C.loss }}>GNPA</span> / <span style={{ color: C.debt }}>NNPA</span> (%)
            </p>
            <LinesChart
              periods={f.periods}
              series={[
                { name: "GNPA", color: C.loss, values: f.gnpa! },
                ...(f.nnpa && nums(f.nnpa).length >= 2 ? [{ name: "NNPA", color: C.debt, values: f.nnpa }] : []),
              ]}
              width={180}
              height={170}
              label="GNPA and NNPA"
            />
          </div>
        )}
      </div>
    </Card>
  );
}

function Mix({ f }: { f: Financials }) {
  const mix = f.mix;
  const cust = f.customers;
  if (!mix && !cust) return null;
  const li = f.periods.length - 1;
  const lastFull = f.periods.map((p, i) => i).filter((i) => !f.periods[i].stub).pop() ?? li;
  let topShare = 0;
  let topLabel = "";
  mix?.items.forEach((it) => {
    const v = it.shares[lastFull];
    if (v !== null && v > topShare) {
      topShare = v;
      topLabel = it.label;
    }
  });
  const concentrated = topShare >= 50 || ((cust?.top10?.[li] ?? 0) as number) >= 50;
  return (
    <Card
      title="Revenue mix and customer dependence"
      sub={mix ? `${mix.basis} · % of revenue` : "Customer concentration"}
      badge={
        concentrated ? <Badge label="Concentration" value="High" tone="bg-amber-50 text-amber-800" /> : undefined
      }
      note={
        <>
          {mix && topLabel && (
            <>
              Largest segment in {f.periods[lastFull].label}: {topLabel} ({pct(topShare)}).{" "}
            </>
          )}
          When about 50% or more of revenue comes from one segment, region or a handful of clients, the dependency
          risk is generally considered higher.
        </>
      }
    >
      {mix && (
        <>
          <div className="space-y-2">
            {f.periods.map((p, i) => {
              const parts = mix.items.map((it, k) => ({ label: it.label, v: it.shares[i], color: MIX_COLORS[k % MIX_COLORS.length] }));
              const total = parts.reduce((s, x) => s + (x.v ?? 0), 0) || 1;
              return (
                <div key={p.label + i} className="flex items-center gap-2">
                  <div className="w-[58px] shrink-0 text-[11px] font-semibold text-slate-600 leading-tight">
                    {p.label}
                    {p.stub && <span className="block text-[9px] font-normal text-amber-700">part-year</span>}
                  </div>
                  <div
                    className={`flex h-6 flex-1 overflow-hidden rounded-md ${p.stub ? "opacity-60 outline outline-1 outline-dashed outline-slate-400" : ""}`}
                    role="img"
                    aria-label={`${p.label} revenue mix`}
                  >
                    {parts.map((x) =>
                      x.v && x.v > 0 ? (
                        <div
                          key={x.label}
                          style={{ width: `${(x.v / total) * 100}%`, background: x.color }}
                          className="flex items-center justify-center text-[10px] font-bold text-white"
                          title={`${x.label}: ${pct(x.v)}`}
                        >
                          {x.v >= 9 ? Math.round(x.v) : ""}
                        </div>
                      ) : null,
                    )}
                  </div>
                </div>
              );
            })}
          </div>
                <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
            {mix.items.map((it, k) => (
              <span key={it.label} className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: MIX_COLORS[k % MIX_COLORS.length] }} />
                {it.label}
              </span>
            ))}
          </div>
        </>
      )}

      {cust && (
        <div className={`rounded-xl bg-slate-50 px-3 py-2.5 ${mix ? "mt-3" : ""}`}>
          <p className="text-xs font-semibold text-slate-700 mb-1.5">Customer concentration (share of revenue)</p>
          <div className="grid gap-1" style={{ gridTemplateColumns: `52px repeat(${f.periods.length}, minmax(0, 1fr))` }}>
            <span />
            {f.periods.map((p, i) => (
              <span key={p.label + i} className="text-[10px] text-slate-500 text-center leading-tight">
                {p.label}
              </span>
            ))}
            {(
              [
                ["Top 5", cust.top5],
                ["Top 10", cust.top10],
              ] as const
            ).map(([name, vals]) =>
              vals ? (
                <FragmentRow key={name} name={name} vals={vals} stubs={f.periods.map((p) => p.stub)} />
              ) : null,
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

function FragmentRow({ name, vals, stubs }: { name: string; vals: Vals; stubs: boolean[] }) {
  return (
    <>
      <span className="text-[11px] font-semibold text-slate-600">{name}</span>
      {vals.map((v, i) => (
        <span
          key={i}
          className={`text-[12px] font-bold text-center ${v !== null && v >= 50 ? "text-amber-700" : "text-slate-800"} ${stubs[i] ? "opacity-70" : ""}`}
        >
          {v === null ? "—" : `${v.toFixed(1)}%`}
        </span>
      ))}
    </>
  );
}

/* ------------------------------------ main ----------------------------------- */

export function FinancialCharts({ data }: { data: Financials }) {
  const f = data;
  const hasStub = f.periods.some((p) => p.stub);
  const isBank = f.kind === "bank_nbfc";
  return (
    <section className="mt-5" aria-labelledby="fin-h">
      <h3 id="fin-h" className="text-lg font-bold text-slate-900">
        Financial snapshot
      </h3>
      <p className="text-xs text-slate-500 mt-0.5 mb-3">
        From the restated financial statements in the RHP · amounts in ₹ crore
        {isBank ? " · bank / NBFC view" : ""}
      </p>
      {hasStub && (
        <p className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 leading-5">
          Dashed bars and hollow points are a part-year period (not annualised). Do not compare them directly with a
          full 12-month year.
        </p>
      )}
      <div className="space-y-3">
        <RevenuePat f={f} />
        <Margins f={f} />
        <CashTest f={f} />
        {isBank ? <BankQuality f={f} /> : <DebtEquity f={f} />}
        <Mix f={f} />
      </div>
    </section>
  );
}

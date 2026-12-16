"use client";

import { useEffect, useMemo, useState } from "react";
import type { Ipo, Status, Category, Investor } from "@/lib/types";

/* =====================================================================
   1) FALLBACK SAMPLE DATA
   Sirf tab dikhta hai jab NSE se data na aa paye.
   ===================================================================== */

const KFIN = "https://ipostatus.kfintech.com/";
const LINK = "https://linkintime.co.in/MIPO/Ipoallotment.html";
const BIGSHARE = "https://ipo.bigshareonline.com/IPO_Status.html";

const SAMPLE_IPOS: Ipo[] = [
  {
    id: "1", name: "Bharat GreenGrid Energy Ltd", category: "Mainboard", status: "Live",
    exchange: "NSE", openDate: "16 Dec", closeDate: "18 Dec", listingDate: "23 Dec",
    priceLow: 310, priceHigh: 326, lotSize: 46, issueSizeCr: 1850, gmp: 72,
    registrar: "KFinTech", allotmentUrl: KFIN, retailSub: 8, sniiSub: 14.2, bniiSub: 21.5,
    retailSharesOffered: 4000000, retailSharesBid: 32000000,
  },
  {
    id: "2", name: "Sanjivani Diagnostics Ltd", category: "Mainboard", status: "Live",
    exchange: "NSE", openDate: "17 Dec", closeDate: "19 Dec", listingDate: "24 Dec",
    priceLow: 480, priceHigh: 505, lotSize: 29, issueSizeCr: 960, gmp: -12,
    registrar: "Link Intime", allotmentUrl: LINK, retailSub: 0.8, sniiSub: 1.1, bniiSub: 2.3,
    retailSharesOffered: 2500000, retailSharesBid: 2000000,
  },
  {
    id: "3", name: "Veda Logistics Technologies Ltd", category: "Mainboard", status: "Upcoming",
    exchange: "NSE", openDate: "22 Dec", closeDate: "24 Dec", listingDate: "29 Dec",
    priceLow: 218, priceHigh: 230, lotSize: 65, issueSizeCr: 1240, gmp: 38,
    registrar: "Bigshare", allotmentUrl: BIGSHARE, retailSub: 0, sniiSub: 0, bniiSub: 0,
  },
  {
    id: "6", name: "Rajdhani Precision Tools Ltd", category: "SME", status: "Live",
    exchange: "NSE Emerge", openDate: "16 Dec", closeDate: "18 Dec", listingDate: "23 Dec",
    priceLow: 92, priceHigh: 98, lotSize: 1200, issueSizeCr: 54, gmp: 41,
    registrar: "Bigshare", allotmentUrl: BIGSHARE, retailSub: 26.4, sniiSub: 48.9, bniiSub: 77.3,
    retailAppsReserved: 9000, retailAppsApplied: 237600,
  },
];

/* =====================================================================
   2) HELPERS (calculations)
   ===================================================================== */

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const fmtMoney = (n: number) => inr.format(n);
const fmtNum = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

function fmtPct(n: number): string {
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
}

function getMetrics(ipo: Ipo) {
  const listingPrice = ipo.priceHigh + ipo.gmp;
  const gainPct = ipo.priceHigh > 0 ? (ipo.gmp / ipo.priceHigh) * 100 : 0;
  const profitPerLot = ipo.gmp * ipo.lotSize;
  const lotAmount = ipo.priceHigh * ipo.lotSize;
  return { listingPrice, gainPct, profitPerLot, lotAmount };
}

/**
 * RETAIL ALLOTMENT CHANCE
 *   Chance = Total Reserved Applications ÷ Total Applications Applied
 *
 * Data jo available ho, usi se calculate hota hai (best -> basic):
 *   1. Applications  : retailAppsReserved ÷ retailAppsApplied
 *   2. Shares        : retailSharesOffered ÷ retailSharesBid
 *   3. Subscription  : 1 ÷ retailSub   (jaise 8x subscribed => 1/8)
 */
interface RetailChance {
  reserved: number;
  applied: number;
  ratio: number; // result of reserved ÷ applied, max 1
  pct: number; // ratio * 100
  oneIn: number; // 1 ÷ ratio
  basis: "applications" | "shares" | "subscription";
}

function getRetailChance(ipo: Ipo): RetailChance | null {
  let reserved = 0;
  let applied = 0;
  let basis: RetailChance["basis"] = "subscription";

  if (ipo.retailAppsReserved && ipo.retailAppsApplied) {
    reserved = ipo.retailAppsReserved;
    applied = ipo.retailAppsApplied;
    basis = "applications";
  } else if (ipo.retailSharesOffered && ipo.retailSharesBid) {
    reserved = ipo.retailSharesOffered;
    applied = ipo.retailSharesBid;
    basis = "shares";
  } else if (ipo.retailSub > 0) {
    reserved = 1;
    applied = ipo.retailSub;
    basis = "subscription";
  } else {
    return null;
  }

  const ratio = Math.min(1, reserved / applied);
  return { reserved, applied, ratio, pct: ratio * 100, oneIn: 1 / ratio, basis };
}

const fmtRatioX = (r: number) => `${r >= 0.1 ? r.toFixed(2) : r.toFixed(3)}x`;
const fmtPctPlain = (p: number) => `${p >= 10 ? p.toFixed(1) : p.toFixed(2)}%`;
const fmtOneIn = (n: number) => (n <= 1.0001 ? "Sure allotment" : `1 in ${n >= 10 ? Math.round(n) : n.toFixed(1)}`);

function chanceTone(pct: number) {
  if (pct >= 50) return { text: "text-emerald-600", bar: "bg-emerald-500", soft: "bg-emerald-50 border-emerald-200" };
  if (pct >= 10) return { text: "text-amber-600", bar: "bg-amber-500", soft: "bg-amber-50 border-amber-200" };
  return { text: "text-rose-600", bar: "bg-rose-500", soft: "bg-rose-50 border-rose-200" };
}

// 1x = 50% bar, 10x = 75%, 100x = full
function subBarWidth(x: number): number {
  if (x <= 0) return 0;
  if (x <= 1) return x * 50;
  return Math.min(100, 50 + Math.log10(x) * 25);
}

const STATUS_STYLE: Record<Status, string> = {
  Live: "bg-emerald-100 text-emerald-700",
  Upcoming: "bg-sky-100 text-sky-700",
  Closed: "bg-amber-100 text-amber-700",
  Listed: "bg-slate-200 text-slate-600",
};

/* =====================================================================
   3) ICONS
   ===================================================================== */

function Svg({ className = "w-5 h-5", children, sw = 2 }: { className?: string; children: React.ReactNode; sw?: number }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}
const IconSearch = ({ className }: { className?: string }) => (
  <Svg className={className}><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></Svg>
);
const IconClose = ({ className }: { className?: string }) => (
  <Svg className={className}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></Svg>
);
const IconCalc = ({ className = "w-4 h-4" }: { className?: string }) => (
  <Svg className={className}><rect x="4" y="2" width="16" height="20" rx="2" /><line x1="8" y1="6" x2="16" y2="6" /><line x1="8" y1="11" x2="8.01" y2="11" /><line x1="12" y1="11" x2="12.01" y2="11" /><line x1="16" y1="11" x2="16.01" y2="11" /><line x1="8" y1="15" x2="8.01" y2="15" /><line x1="12" y1="15" x2="12.01" y2="15" /><line x1="16" y1="15" x2="16.01" y2="15" /></Svg>
);
const IconExternal = ({ className = "w-4 h-4" }: { className?: string }) => (
  <Svg className={className}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></Svg>
);
const IconTrend = ({ className }: { className?: string }) => (
  <Svg className={className} sw={2.5}><polyline points="22 7 13.5 15.5 8.5 10.5 2 17" /><polyline points="16 7 22 7 22 13" /></Svg>
);
const IconRefresh = ({ className = "w-4 h-4" }: { className?: string }) => (
  <Svg className={className}><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></Svg>
);

/* =====================================================================
   4) SMALL UI PIECES
   ===================================================================== */

function SubBar({ label, x }: { label: string; x: number }) {
  const has = x > 0;
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] mb-1">
        <span className="text-slate-500">{label}</span>
        <span className="font-semibold text-slate-800">{has ? `${fmtNum(x)}x` : "—"}</span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div
          className={`h-full rounded-full ${x >= 1 ? "bg-emerald-500" : "bg-amber-400"}`}
          style={{ width: `${subBarWidth(x)}%` }}
        />
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white/10 backdrop-blur px-3.5 py-3 border border-white/15">
      <p className="text-[11px] text-emerald-50/80">{label}</p>
      <p className="text-lg font-bold text-white leading-tight mt-0.5">{value}</p>
      {sub && <p className="text-[11px] text-emerald-50/80 truncate mt-0.5">{sub}</p>}
    </div>
  );
}

function RetailChanceBox({ ipo }: { ipo: Ipo }) {
  const c = getRetailChance(ipo);

  if (!c) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
        <p className="text-xs font-semibold text-slate-700">Retail allotment chance</p>
        <p className="text-[11px] text-slate-500 mt-0.5">Bidding shuru hone ke baad yahan dikhega.</p>
      </div>
    );
  }

  const tone = chanceTone(c.pct);
  const basisText =
    c.basis === "applications"
      ? `${fmtNum(c.reserved)} reserved ÷ ${fmtNum(c.applied)} applied (applications)`
      : c.basis === "shares"
      ? `${fmtNum(c.reserved)} reserved ÷ ${fmtNum(c.applied)} bid (shares)`
      : `1 ÷ ${fmtNum(c.applied)}x retail subscription`;

  return (
    <div className={`rounded-2xl border px-4 py-3 ${tone.soft}`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-700">Retail allotment chance</p>
          <p className="text-[11px] text-slate-500">{fmtOneIn(c.oneIn)}</p>
        </div>
        <div className="text-right">
          <p className={`text-2xl font-extrabold leading-none ${tone.text}`}>{fmtPctPlain(c.pct)}</p>
          <p className={`text-xs font-semibold mt-1 ${tone.text}`}>{fmtRatioX(c.ratio)}</p>
        </div>
      </div>
      <div className="h-2 rounded-full bg-white/80 overflow-hidden mt-2.5">
        <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${Math.max(2, c.pct)}%` }} />
      </div>
      <p className="text-[10px] text-slate-500 mt-1.5">{basisText}</p>
    </div>
  );
}

/* =====================================================================
   5) CALCULATOR POPUP
   ===================================================================== */

function Row({ label, value, bold, tone }: { label: string; value: string; bold?: boolean; tone?: "green" | "red" }) {
  const color = tone === "green" ? "text-emerald-600" : tone === "red" ? "text-rose-600" : "text-slate-900";
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-sm text-slate-600">{label}</span>
      <span className={`text-sm text-right ${bold ? "font-semibold" : "font-medium"} ${color}`}>{value}</span>
    </div>
  );
}

function CalculatorModal({ ipo, onClose }: { ipo: Ipo; onClose: () => void }) {
  const { lotAmount } = getMetrics(ipo);

  const limits = useMemo(() => {
    const retailMax = Math.max(1, Math.floor(200000 / lotAmount));
    const sniiMin = retailMax + 1;
    const sniiMax = Math.max(sniiMin, Math.floor(1000000 / lotAmount));
    const bniiMin = sniiMax + 1;
    const bniiMax = Math.max(bniiMin, Math.floor(100000000 / lotAmount));
    return {
      Retail: { min: 1, max: retailMax },
      sNII: { min: sniiMin, max: sniiMax },
      bNII: { min: bniiMin, max: bniiMax },
    } as Record<Investor, { min: number; max: number }>;
  }, [lotAmount]);

  const [investor, setInvestor] = useState<Investor>("Retail");
  const [lotsInput, setLotsInput] = useState("1");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const range = limits[investor];
  const parsed = parseInt(lotsInput, 10);
  const lots = Number.isFinite(parsed) ? Math.min(range.max, Math.max(range.min, parsed)) : range.min;

  const sub = investor === "Retail" ? ipo.retailSub : investor === "sNII" ? ipo.sniiSub : ipo.bniiSub;
  const rc = getRetailChance(ipo);
  // Retail: reserved ÷ applied.  NII: proportionate => 1 ÷ subscription
  const probability =
    investor === "Retail" && rc ? rc.pct : !sub || sub <= 1 ? 100 : Math.min(100, 100 / sub);
  const ratio = probability / 100;
  const expectedLots = lots * ratio;

  const totalInvestment = lots * lotAmount;
  const profitIfAllotted = ipo.gmp * ipo.lotSize * lots;
  const expectedProfit = ipo.gmp * ipo.lotSize * expectedLots;

  const pickInvestor = (c: Investor) => {
    setInvestor(c);
    setLotsInput(String(limits[c].min));
  };
  const adjust = (d: number) => setLotsInput(String(Math.min(range.max, Math.max(range.min, lots + d))));

  const investors: { key: Investor; hint: string }[] = [
    { key: "Retail", hint: "up to ₹2L" },
    { key: "sNII", hint: "₹2L–10L" },
    { key: "bNII", hint: "above ₹10L" },
  ];

  const hasData = investor === "Retail" ? !!rc : sub > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true">
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl max-h-[92vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-white flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-slate-100">
          <div>
            <p className="text-xs font-semibold text-emerald-600">Profit &amp; Allotment Calculator</p>
            <h3 className="text-base font-bold text-slate-900 leading-snug">{ipo.name}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {fmtMoney(ipo.priceHigh)} • Lot {ipo.lotSize} • {fmtMoney(lotAmount)} / lot
            </p>
          </div>
          <button onClick={onClose} className="p-2 -mr-2 rounded-full text-slate-500 hover:bg-slate-100" aria-label="Close">
            <IconClose />
          </button>
        </div>

        <div className="px-5 py-4 space-y-5">
          <div className="grid grid-cols-3 gap-2">
            {investors.map((c) => (
              <button
                key={c.key}
                onClick={() => pickInvestor(c.key)}
                className={`rounded-xl border px-2 py-2.5 text-center transition ${
                  investor === c.key ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="block text-sm font-semibold">{c.key}</span>
                <span className="block text-[11px] text-slate-500">{c.hint}</span>
              </button>
            ))}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-slate-700">Number of lots</p>
              <p className="text-xs text-slate-500">Allowed: {fmtNum(range.min)} – {fmtNum(range.max)}</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => adjust(-1)} className="w-11 h-11 rounded-xl border border-slate-200 text-lg font-semibold text-slate-700 hover:bg-slate-50" aria-label="Decrease lots">−</button>
              <input
                type="number" inputMode="numeric" min={range.min} max={range.max} value={lotsInput}
                onChange={(e) => setLotsInput(e.target.value)} onBlur={() => setLotsInput(String(lots))}
                className="flex-1 h-11 rounded-xl border border-slate-200 text-center text-base font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button onClick={() => adjust(1)} className="w-11 h-11 rounded-xl border border-slate-200 text-lg font-semibold text-slate-700 hover:bg-slate-50" aria-label="Increase lots">+</button>
            </div>
            <p className="text-xs text-slate-500 mt-1.5">{fmtNum(lots * ipo.lotSize)} shares in total</p>
          </div>

          <div className="rounded-2xl bg-slate-50 p-4 space-y-3">
            <Row
              label="Allotment chance"
              value={hasData ? `${fmtPctPlain(probability)} • ${fmtRatioX(ratio)} • ${fmtOneIn(1 / ratio)}` : "Data not available yet"}
              bold
            />
            <Row label={`${investor} subscription`} value={sub > 0 ? `${fmtNum(sub)}x` : "—"} />
            <Row label="Total investment" value={fmtMoney(totalInvestment)} bold />
            <Row label="Expected allotted lots" value={`${fmtNum(expectedLots)} of ${lots}`} />
            <div className="h-px bg-slate-200" />
            <Row label="Profit if fully allotted" value={`${profitIfAllotted >= 0 ? "+" : "−"}${fmtMoney(Math.abs(profitIfAllotted))}`} tone={profitIfAllotted >= 0 ? "green" : "red"} bold />
            <Row label="Probability-weighted profit" value={`${expectedProfit >= 0 ? "+" : "−"}${fmtMoney(Math.abs(Math.round(expectedProfit)))}`} tone={expectedProfit >= 0 ? "green" : "red"} />
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500">
            {investor === "Retail"
              ? "Retail allotment ek lottery hai: zyada lots lagane se chance nahi badhta, sirf allot hone par amount badhta hai."
              : "NII allotment proportionate hota hai: oversubscribed hone par lagbhag 1 / subscription lots milte hain."}{" "}
            GMP ({ipo.gmp >= 0 ? "+" : "−"}₹{Math.abs(ipo.gmp)}) unofficial hai aur kabhi bhi badal sakta hai.
          </p>

          <button onClick={onClose} className="w-full h-12 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   6) IPO CARD
   ===================================================================== */

function IpoCard({ ipo, onCalculate }: { ipo: Ipo; onCalculate: (ipo: Ipo) => void }) {
  const { listingPrice, gainPct, profitPerLot, lotAmount } = getMetrics(ipo);
  const positive = ipo.gmp >= 0;
  const hasGmp = ipo.gmp !== 0;

  return (
    <article className="bg-white rounded-3xl border border-slate-200/80 p-4 sm:p-5 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition">
      {/* top */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-slate-900 leading-snug">{ipo.name}</h2>
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${STATUS_STYLE[ipo.status]}`}>
              {ipo.status === "Live" ? "● Live" : ipo.status}
            </span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{ipo.category}</span>
            <span className="text-[11px] text-slate-400">{ipo.exchange}</span>
          </div>
        </div>
        <div className={`shrink-0 text-right rounded-2xl px-3 py-2 ${!hasGmp ? "bg-slate-100" : positive ? "bg-emerald-50" : "bg-rose-50"}`}>
          <p className="text-[10px] font-medium text-slate-500">GMP</p>
          <p className={`text-base font-extrabold leading-tight ${!hasGmp ? "text-slate-400" : positive ? "text-emerald-600" : "text-rose-600"}`}>
            {hasGmp ? `${positive ? "+" : "−"}₹${Math.abs(ipo.gmp)}` : "NA"}
          </p>
          {hasGmp && <p className={`text-[11px] font-semibold ${positive ? "text-emerald-600" : "text-rose-600"}`}>{fmtPct(gainPct)}</p>}
        </div>
      </div>

      {/* price grid */}
      <div className="grid grid-cols-3 gap-2 mt-4 ro

"use client";

// ============================================================
// FILE: app/page.tsx
// Indian IPO Tracker - complete app in ONE file.
// Needs only: Next.js (App Router) + Tailwind CSS. No other packages.
// ============================================================

import { useEffect, useMemo, useState } from "react";

/* ----------------------------- TYPES ----------------------------- */

type Status = "Live" | "Upcoming" | "Closed" | "Listed";
type Category = "Mainboard" | "SME";
type Investor = "Retail" | "sNII" | "bNII";

interface Ipo {
  id: string;
  name: string;
  category: Category;
  status: Status;
  exchange: string;
  openDate: string;
  closeDate: string;
  listingDate: string;
  priceLow: number;
  priceHigh: number;
  lotSize: number;
  issueSizeCr: number;
  gmp: number;
  registrar: string;
  allotmentUrl: string;
  retailSub: number;
  sniiSub: number;
  bniiSub: number;
  listedAt?: number;
}

/* ------------------------- SAMPLE DATA --------------------------- */
// NOTE: These are illustrative sample IPOs (fictional companies) used
// when no live API is configured.

const KFIN = "https://ipostatus.kfintech.com/";
const LINK = "https://linkintime.co.in/MIPO/Ipoallotment.html";
const BIGSHARE = "https://ipo.bigshareonline.com/IPO_Status.html";

const SAMPLE_IPOS: Ipo[] = [
  {
    id: "1",
    name: "Bharat GreenGrid Energy Ltd",
    category: "Mainboard",
    status: "Live",
    exchange: "NSE, BSE",
    openDate: "16 Dec",
    closeDate: "18 Dec",
    listingDate: "23 Dec",
    priceLow: 310,
    priceHigh: 326,
    lotSize: 46,
    issueSizeCr: 1850,
    gmp: 72,
    registrar: "KFinTech",
    allotmentUrl: KFIN,
    retailSub: 8,
    sniiSub: 14.2,
    bniiSub: 21.5,
  },
  {
    id: "2",
    name: "Sanjivani Diagnostics Ltd",
    category: "Mainboard",
    status: "Live",
    exchange: "NSE, BSE",
    openDate: "17 Dec",
    closeDate: "19 Dec",
    listingDate: "24 Dec",
    priceLow: 480,
    priceHigh: 505,
    lotSize: 29,
    issueSizeCr: 960,
    gmp: -12,
    registrar: "Link Intime",
    allotmentUrl: LINK,
    retailSub: 0.8,
    sniiSub: 1.1,
    bniiSub: 2.3,
  },
  {
    id: "3",
    name: "Veda Logistics Technologies Ltd",
    category: "Mainboard",
    status: "Upcoming",
    exchange: "NSE, BSE",
    openDate: "22 Dec",
    closeDate: "24 Dec",
    listingDate: "29 Dec",
    priceLow: 218,
    priceHigh: 230,
    lotSize: 65,
    issueSizeCr: 1240,
    gmp: 38,
    registrar: "Bigshare",
    allotmentUrl: BIGSHARE,
    retailSub: 0,
    sniiSub: 0,
    bniiSub: 0,
  },
  {
    id: "4",
    name: "Kaveri AgriTech Solutions Ltd",
    category: "Mainboard",
    status: "Closed",
    exchange: "NSE, BSE",
    openDate: "11 Dec",
    closeDate: "15 Dec",
    listingDate: "18 Dec",
    priceLow: 150,
    priceHigh: 158,
    lotSize: 94,
    issueSizeCr: 720,
    gmp: 24,
    registrar: "KFinTech",
    allotmentUrl: KFIN,
    retailSub: 12.5,
    sniiSub: 33.8,
    bniiSub: 58.1,
  },
  {
    id: "5",
    name: "Nimbus Cloudworks Ltd",
    category: "Mainboard",
    status: "Listed",
    exchange: "NSE, BSE",
    openDate: "2 Dec",
    closeDate: "4 Dec",
    listingDate: "9 Dec",
    priceLow: 395,
    priceHigh: 415,
    lotSize: 36,
    issueSizeCr: 2100,
    gmp: 55,
    registrar: "Link Intime",
    allotmentUrl: LINK,
    retailSub: 5.4,
    sniiSub: 9.7,
    bniiSub: 18.2,
    listedAt: 462,
  },
  {
    id: "6",
    name: "Rajdhani Precision Tools Ltd",
    category: "SME",
    status: "Live",
    exchange: "NSE Emerge",
    openDate: "16 Dec",
    closeDate: "18 Dec",
    listingDate: "23 Dec",
    priceLow: 92,
    priceHigh: 98,
    lotSize: 1200,
    issueSizeCr: 54,
    gmp: 41,
    registrar: "Bigshare",
    allotmentUrl: BIGSHARE,
    retailSub: 26.4,
    sniiSub: 48.9,
    bniiSub: 77.3,
  },
  {
    id: "7",
    name: "Sagar Marine Foods Ltd",
    category: "SME",
    status: "Upcoming",
    exchange: "BSE SME",
    openDate: "23 Dec",
    closeDate: "26 Dec",
    listingDate: "31 Dec",
    priceLow: 66,
    priceHigh: 70,
    lotSize: 2000,
    issueSizeCr: 38,
    gmp: 9,
    registrar: "KFinTech",
    allotmentUrl: KFIN,
    retailSub: 0,
    sniiSub: 0,
    bniiSub: 0,
  },
  {
    id: "8",
    name: "Tulsi HomeCare Products Ltd",
    category: "SME",
    status: "Closed",
    exchange: "NSE Emerge",
    openDate: "10 Dec",
    closeDate: "14 Dec",
    listingDate: "17 Dec",
    priceLow: 120,
    priceHigh: 128,
    lotSize: 1000,
    issueSizeCr: 62,
    gmp: -6,
    registrar: "Link Intime",
    allotmentUrl: LINK,
    retailSub: 3.2,
    sniiSub: 5.5,
    bniiSub: 9.1,
  },
  {
    id: "9",
    name: "Orbit Fintech Services Ltd",
    category: "SME",
    status: "Listed",
    exchange: "BSE SME",
    openDate: "1 Dec",
    closeDate: "3 Dec",
    listingDate: "8 Dec",
    priceLow: 105,
    priceHigh: 110,
    lotSize: 1200,
    issueSizeCr: 47,
    gmp: 28,
    registrar: "Bigshare",
    allotmentUrl: BIGSHARE,
    retailSub: 61.3,
    sniiSub: 120.4,
    bniiSub: 210.7,
    listedAt: 143,
  },
];

/* --------------------------- HELPERS ----------------------------- */

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const inr2 = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

function fmtMoney(n: number): string {
  return inr.format(n);
}

function fmtPct(n: number): string {
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
}

function getMetrics(ipo: Ipo) {
  const listingPrice = ipo.priceHigh + ipo.gmp;
  const gainPct = ipo.priceHigh > 0 ? (ipo.gmp / ipo.priceHigh) * 100 : 0;
  const profitPerLot = ipo.gmp * ipo.lotSize;
  const lotAmount = ipo.priceHigh * ipo.lotSize;
  return { listingPrice, gainPct, profitPerLot, lotAmount };
}

// Retail allotment probability = 100 / subscription multiple, capped at 100
function retailProbability(sub: number): number {
  if (!sub || sub <= 1) return 100;
  return Math.min(100, 100 / sub);
}

function oneInN(sub: number): string {
  if (!sub || sub <= 1) return "Sure allotment";
  return `1 in ${Math.round(sub)}`;
}

function fmtProb(p: number): string {
  return `${Number.isInteger(p) ? p : p.toFixed(1)}%`;
}

const STATUS_STYLE: Record<Status, string> = {
  Live: "bg-green-50 text-green-700 border-green-200",
  Upcoming: "bg-blue-50 text-blue-700 border-blue-200",
  Closed: "bg-amber-50 text-amber-700 border-amber-200",
  Listed: "bg-gray-100 text-gray-600 border-gray-200",
};

/* ---------------------------- ICONS ------------------------------ */
// Small inline SVG icons (no icon library needed)

function IconSearch({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function IconClose({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function IconCalc({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <line x1="8" y1="6" x2="16" y2="6" />
      <line x1="8" y1="11" x2="8.01" y2="11" />
      <line x1="12" y1="11" x2="12.01" y2="11" />
      <line x1="16" y1="11" x2="16.01" y2="11" />
      <line x1="8" y1="15" x2="8.01" y2="15" />
      <line x1="12" y1="15" x2="12.01" y2="15" />
      <line x1="16" y1="15" x2="16.01" y2="15" />
      <line x1="8" y1="19" x2="8.01" y2="19" />
      <line x1="12" y1="19" x2="16" y2="19" />
    </svg>
  );
}

function IconExternal({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

function IconTrend({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <polyline points="16 7 22 7 22 13" />
    </svg>
  );
}

function IconAlert({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

/* ------------------------ CALCULATOR MODAL ----------------------- */

function CalculatorModal({ ipo, onClose }: { ipo: Ipo; onClose: () => void }) {
  const { lotAmount } = getMetrics(ipo);

  // Retail: up to Rs 2 lakh. sNII: Rs 2 lakh - Rs 10 lakh. bNII: above Rs 10 lakh.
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
  const [lotsInput, setLotsInput] = useState<string>("1");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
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
  const lots = Number.isFinite(parsed)
    ? Math.min(range.max, Math.max(range.min, parsed))
    : range.min;

  const sub =
    investor === "Retail" ? ipo.retailSub : investor === "sNII" ? ipo.sniiSub : ipo.bniiSub;

  // Retail: lottery, one application = 1 chance (lots don't change the chance).
  // NII: proportionate allotment, expected share ratio = 1 / subscription.
  const probability = retailProbability(sub);
  const expectedLots = (lots * probability) / 100;

  const totalInvestment = lots * lotAmount;
  const profitIfAllotted = ipo.gmp * ipo.lotSize * lots;
  const expectedProfit = ipo.gmp * ipo.lotSize * expectedLots;

  const pickInvestor = (c: Investor) => {
    setInvestor(c);
    setLotsInput(String(limits[c].min));
  };

  const adjust = (delta: number) => {
    const next = Math.min(range.max, Math.max(range.min, lots + delta));
    setLotsInput(String(next));
  };

  const investors: { key: Investor; label: string; hint: string }[] = [
    { key: "Retail", label: "Retail", hint: "up to ₹2L" },
    { key: "sNII", label: "sNII", hint: "₹2L–10L" },
    { key: "bNII", label: "bNII", hint: "above ₹10L" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-gray-100">
          <div>
            <p className="text-xs font-medium text-emerald-600">Check Allotment &amp; Profit</p>
            <h3 className="text-base font-semibold text-gray-900 leading-snug">{ipo.name}</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Price {fmtMoney(ipo.priceHigh)} • Lot {ipo.lotSize} shares • {fmtMoney(lotAmount)} / lot
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 -mr-2 rounded-full text-gray-500 hover:bg-gray-100"
            aria-label="Close"
          >
            <IconClose />
          </button>
        </div>

        <div className="px-5 py-4 space-y-5">
          {/* Investor category */}
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">Investor category</p>
            <div className="grid grid-cols-3 gap-2">
              {investors.map((c) => (
                <button
                  key={c.key}
                  onClick={() => pickInvestor(c.key)}
                  className={`rounded-xl border px-2 py-2.5 text-center transition ${
                    investor === c.key
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                      : "border-gray-200 text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <span className="block text-sm font-semibold">{c.label}</span>
                  <span className="block text-[11px] text-gray-500">{c.hint}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Lots */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-gray-700">Number of lots</p>
              <p className="text-xs text-gray-500">
                Allowed: {range.min.toLocaleString("en-IN")} – {range.max.toLocaleString("en-IN")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => adjust(-1)}
                className="w-11 h-11 rounded-xl border border-gray-200 text-lg font-semibold text-gray-700 hover:bg-gray-50"
                aria-label="Decrease lots"
              >
                −
              </button>
              <input
                type="number"
                inputMode="numeric"
                min={range.min}
                max={range.max}
                value={lotsInput}
                onChange={(e) => setLotsInput(e.target.value)}
                onBlur={() => setLotsInput(String(lots))}
                className="flex-1 h-11 rounded-xl border border-gray-200 text-center text-base font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                onClick={() => adjust(1)}
                className="w-11 h-11 rounded-xl border border-gray-200 text-lg font-semibold text-gray-700 hover:bg-gray-50"
                aria-label="Increase lots"
              >
                +
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-1.5">
              {(lots * ipo.lotSize).toLocaleString("en-IN")} shares in total
            </p>
          </div>

          {/* Results */}
          <div className="rounded-2xl bg-gray-50 p-4 space-y-3">
            <Row
              label={investor === "Retail" ? "Allotment probability" : "Expected allotment ratio"}
              value={
                sub > 0
                  ? `${fmtProb(probability)} • ${oneInN(sub)}`
                  : "Subscription data not available yet"
              }
              bold
            />
            <Row
              label={`${investor} subscription`}
              value={sub > 0 ? `${sub}x` : "—"}
            />
            <Row label="Total investment required" value={fmtMoney(totalInvestment)} bold />
            <Row
              label="Expected allotted lots"
              value={`${expectedLots.toLocaleString("en-IN", { maximumFractionDigits: 2 })} of ${lots}`}
            />
            <div className="h-px bg-gray-200" />
            <Row
              label="Profit if fully allotted"
              value={`${profitIfAllotted >= 0 ? "+" : "−"}${fmtMoney(Math.abs(profitIfAllotted))}`}
              tone={profitIfAllotted >= 0 ? "green" : "red"}
              bold
            />
            <Row
              label="Probability-weighted profit"
              value={`${expectedProfit >= 0 ? "+" : "−"}${fmtMoney(Math.abs(Math.round(expectedProfit)))}`}
              tone={expectedProfit >= 0 ? "green" : "red"}
            />
          </div>

          <p className="text-[11px] leading-relaxed text-gray-500">
            {investor === "Retail"
              ? "Retail allotment is a lottery: applying for more lots does not improve your chance, it only raises the amount you get if selected."
              : "NII allotment is proportionate: if the category is oversubscribed, you receive roughly 1 / subscription of the lots you applied for."}{" "}
            Estimates use the current GMP ({ipo.gmp >= 0 ? "+" : "−"}₹{Math.abs(ipo.gmp)}), which is unofficial and can change anytime.
          </p>

          <button
            onClick={onClose}
            className="w-full h-12 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  bold,
  tone,
}: {
  label: string;
  value: string;
  bold?: boolean;
  tone?: "green" | "red";
}) {
  const color = tone === "green" ? "text-green-600" : tone === "red" ? "text-red-600" : "text-gray-900";
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-sm text-gray-600">{label}</span>
      <span className={`text-sm text-right ${bold ? "font-semibold" : "font-medium"} ${color}`}>
        {value}
      </span>
    </div>
  );
}

/* ----------------------------- IPO CARD -------------------------- */

function IpoCard({ ipo, onCalculate }: { ipo: Ipo; onCalculate: (ipo: Ipo) => void }) {
  const { listingPrice, gainPct, profitPerLot, lotAmount } = getMetrics(ipo);
  const positive = ipo.gmp >= 0;
  const hasSub = ipo.retailSub > 0;
  const prob = retailProbability(ipo.retailSub);

  return (
    <article className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-gray-900 leading-snug">{ipo.name}</h2>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${STATUS_STYLE[ipo.status]}`}>
              {ipo.status === "Live" ? "● Live" : ipo.status}
            </span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
              {ipo.category}
            </span>
            <span className="text-[11px] text-gray-400">{ipo.exchange}</span>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span
            className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-lg ${
              positive ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
            }`}
          >
            GMP {positive ? "+" : "−"}₹{Math.abs(ipo.gmp)}
          </span>
          <p className={`text-sm font-semibold mt-1 ${positive ? "text-green-600" : "text-red-600"}`}>
            {fmtPct(gainPct)}
          </p>
        </div>
      </div>

      {/* Key numbers */}
      <div className="grid grid-cols-3 gap-2 mt-4">
        <Stat label="Price band" value={`₹${ipo.priceLow}–${ipo.priceHigh}`} />
        <Stat label="Lot size" value={`${ipo.lotSize.toLocaleString("en-IN")} sh`} />
        <Stat label="Min. invest" value={fmtMoney(lotAmount)} />
      </div>

      {/* Listing estimates */}
      <div className="mt-3 rounded-xl bg-gray-50 p-3 grid grid-cols-3 gap-2">
        <div>
          <p className="text-[11px] text-gray-500">
            {ipo.status === "Listed" && ipo.listedAt ? "Listed at" : "Est. listing"}
          </p>
          <p className="text-sm font-semibold text-gray-900">
            {fmtMoney(ipo.status === "Listed" && ipo.listedAt ? ipo.listedAt : listingPrice)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-gray-500">Exp. gain</p>
          <p className={`text-sm font-semibold ${positive ? "text-green-600" : "text-red-600"}`}>
            {fmtPct(gainPct)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-gray-500">Profit / lot</p>
          <p className={`text-sm font-semibold ${positive ? "text-green-600" : "text-red-600"}`}>
            {positive ? "+" : "−"}
            {fmtMoney(Math.abs(profitPerLot))}
          </p>
        </div>
      </div>

      {/* Allotment chance */}
      <div className="mt-3 flex items-center justify-between rounded-xl border border-gray-100 px-3 py-2.5">
        <div>
          <p className="text-[11px] text-gray-500">Retail allotment chance</p>
          <p className="text-sm font-semibold text-gray-900">
            {hasSub ? `${fmtProb(prob)} • ${oneInN(ipo.retailSub)}` : "Awaiting subscription"}
          </p>
        </div>
        {hasSub && (
          <div className="text-right">
            <p className="text-[11px] text-gray-500">Retail subscribed</p>
            <p className="text-sm font-semibold text-gray-900">{ipo.retailSub}x</p>
          </div>
        )}
      </div>

      {/* Dates + issue size */}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
        <span>
          Open <b className="font-medium text-gray-700">{ipo.openDate}</b>
        </span>
        <span>
          Close <b className="font-medium text-gray-700">{ipo.closeDate}</b>
        </span>
        <span>
          Listing <b className="font-medium text-gray-700">{ipo.listingDate}</b>
        </span>
        <span>
          Size <b className="font-medium text-gray-700">₹{ipo.issueSizeCr.toLocaleString("en-IN")} Cr</b>
        </span>
      </div>

      {/* Actions */}
      <div className="mt-4 flex gap-2">
        <button
          onClick={() => onCalculate(ipo)}
          className="flex-1 h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition"
        >
          <IconCalc /> Check Allotment &amp; Profit
        </button>
        <a
          href={ipo.allotmentUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="h-11 px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition"
          title={`Check allotment status on ${ipo.registrar}`}
        >
          {ipo.registrar} <IconExternal className="w-3.5 h-3.5" />
        </a>
      </div>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] text-gray-500">{label}</p>
      <p className="text-sm font-semibold text-gray-900">{value}</p>
    </div>
  );
}

/* ------------------------------ PAGE ----------------------------- */

const STATUS_TABS: ("All" | Status)[] = ["All", "Live", "Upcoming", "Closed", "Listed"];
const CATEGORY_TABS: ("All" | Category)[] = ["All", "Mainboard", "SME"];

export default function Page() {
  const [ipos, setIpos] = useState<Ipo[]>(SAMPLE_IPOS);
  const [usingLive, setUsingLive] = useState(false);
  const [status, setStatus] = useState<"All" | Status>("All");
  const [category, setCategory] = useState<"All" | Category>("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Ipo | null>(null);

  // OPTIONAL live data: set NEXT_PUBLIC_IPO_API_URL in a .env.local file.
  // The API must return a JSON array shaped like the `Ipo` type above.
  // If it is not set or fails, the sample data above is used automatically.
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_IPO_API_URL;
    if (!url) return;
    let cancelled = false;
    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad response"))))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.ipos;
        if (!cancelled && Array.isArray(list) && list.length > 0) {
          setIpos(list as Ipo[]);
          setUsingLive(true);
        }
      })
      .catch(() => {
        /* keep sample data */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => {
    const base = ipos.filter((i) => category === "All" || i.category === category);
    const c: Record<string, number> = { All: base.length };
    STATUS_TABS.slice(1).forEach((s) => {
      c[s] = base.filter((i) => i.status === s).length;
    });
    return c;
  }, [ipos, category]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ipos.filter(
      (i) =>
        (status === "All" || i.status === status) &&
        (category === "All" || i.category === category) &&
        (q === "" || i.name.toLowerCase().includes(q))
    );
  }, [ipos, status, category, query]);

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      {/* Top bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 pt-4 pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white inline-flex items-center justify-center">
                <IconTrend className="w-4 h-4" />
              </span>
              <div>
                <h1 className="text-lg font-bold leading-none">IPO Tracker</h1>
                <p className="text-[11px] text-gray-500 mt-1">
                  {usingLive ? "Live data" : "Sample data"} • GMP &amp; allotment insights
                </p>
              </div>
            </div>
          </div>

          {/* Search */}
          <div className="relative mt-3">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              <IconSearch className="w-4 h-4" />
            </span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search IPO by company name"
              className="w-full h-11 pl-9 pr-9 rounded-xl bg-gray-100 text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-600"
                aria-label="Clear search"
              >
                <IconClose className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Status tabs */}
          <div className="mt-3 flex gap-2 overflow-x-auto -mx-4 px-4 pb-1">
            {STATUS_TABS.map((s) => (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={`shrink-0 px-4 h-9 rounded-full text-sm font-medium border transition ${
                  status === s
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                }`}
              >
                {s}
                <span className={`ml-1.5 text-xs ${status === s ? "text-emerald-100" : "text-gray-400"}`}>
                  {counts[s] ?? 0}
                </span>
              </button>
            ))}
          </div>

          {/* Category toggle */}
          <div className="mt-2 inline-flex rounded-xl bg-gray-100 p-1">
            {CATEGORY_TABS.map((c) => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={`px-4 h-8 rounded-lg text-sm font-medium transition ${
                  category === c ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* List */}
      <main className="max-w-3xl mx-auto px-4 py-4">
        {filtered.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-base font-semibold text-gray-700">No IPOs found</p>
            <p className="text-sm text-gray-500 mt-1">Try a different filter or search term.</p>
            <button
              onClick={() => {
                setQuery("");
                setStatus("All");
                setCategory("All");
              }}
              className="mt-4 px-4 h-10 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {filtered.map((ipo) => (
              <IpoCard key={ipo.id} ipo={ipo} onCalculate={setSelected} />
            ))}
          </div>
        )}
      </main>

      {/* Footer disclaimer */}
      <footer className="max-w-3xl mx-auto px-4 pb-10 pt-2">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex gap-3">
          <span className="text-amber-600 mt-0.5 shrink-0">
            <IconAlert />
          </span>
          <p className="text-xs leading-relaxed text-amber-900">
            <b>Market risk disclaimer:</b> Grey Market Premium (GMP) is unofficial, unregulated and
            based on informal trading sentiment. It can change quickly and may not reflect the actual
            listing price. Estimated listing price, gains and profit shown here are for information
            only and are not investment advice or a guarantee of returns. Investing in IPOs involves
            risk, including loss of capital. Please read the RHP/DRHP and consult a SEBI-registered
            advisor before investing.
          </p>
        </div>
      </footer>

      {/* Modal */}
      {selected && <CalculatorModal ipo={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
Ye file diya hai claude

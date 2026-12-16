"use client";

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

      <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-gray-100 text-xs">
        <div>
          <p className="text-gray-400">Price Band</p>
          <p className="font-semibold text-gray-900 mt-0.5">
            ₹{ipo.priceLow}–{ipo.priceHigh}
          </p>
        </div>
        <div>
          <p className="text-gray-400">Min Lot ({ipo.lotSize})</p>
          <p className="font-semibold text-gray-900 mt-0.5">{fmtMoney(lotAmount)}</p>
        </div>
        <div className="text-right">
          <p className="text-gray-400">{ipo.listedAt ? "Listed At" : "Est. Listing"}</p>
          <p className="font-semibold text-gray-900 mt-0.5">
            {fmtMoney(ipo.listedAt ?? listingPrice)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-gray-100 text-xs">
        <div>
          <p className="text-gray-400">Dates</p>
          <p className="font-medium text-gray-700 mt-0.5">
            {ipo.openDate} – {ipo.closeDate}
          </p>
        </div>
        <div>
          <p className="text-gray-400">Listing Date</p>
          <p className="font-medium text-gray-700 mt-0.5">{ipo.listingDate}</p>
        </div>
        <div className="text-right">
          <p className="text-gray-400">Est. Profit / Lot</p>
          <p className={`font-semibold mt-0.5 ${positive ? "text-green-600" : "text-red-600"}`}>
            {profitPerLot >= 0 ? "+" : "−"}
            {fmtMoney(Math.abs(profitPerLot))}
          </p>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
        <div className="flex items-center gap-3 text-gray-600">
          <span>
            Retail: <strong className="text-gray-900">{hasSub ? `${ipo.retailSub}x` : "—"}</strong>
          </span>
          <span>
            sNII: <strong className="text-gray-900">{hasSub ? `${ipo.sniiSub}x` : "—"}</strong>
          </span>
          <span>
            bNII: <strong className="text-gray-900">{hasSub ? `${ipo.bniiSub}x` : "—"}</strong>
          </span>
        </div>
        {hasSub && (
          <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
            Chance: {fmtProb(prob)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 mt-4">
        <button
          onClick={() => onCalculate(ipo)}
          className="h-10 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-emerald-700 transition"
        >
          <IconCalc />
          <span>Profit &amp; Chances</span>
        </button>
        <a
          href={ipo.allotmentUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="h-10 rounded-xl border border-gray-200 text-gray-700 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-gray-50 transition"
        >
          <span>Allotment ({ipo.registrar})</span>
          <IconExternal />
        </a>
      </div>
    </article>
  );
}

/* ----------------------------- MAIN PAGE ------------------------- */

export default function Home() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | Status>("All");
  const [catFilter, setCatFilter] = useState<"All" | Category>("All");
  const [selectedIpo, setSelectedIpo] = useState<Ipo | null>(null);

  const filteredIpos = useMemo(() => {
    return SAMPLE_IPOS.filter((ipo) => {
      const matchesSearch =
        ipo.name.toLowerCase().includes(search.toLowerCase()) ||
        ipo.registrar.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === "All" || ipo.status === statusFilter;
      const matchesCat = catFilter === "All" || ipo.category === catFilter;
      return matchesSearch && matchesStatus && matchesCat;
    });
  }, [search, statusFilter, catFilter]);

  const statuses: ("All" | Status)[] = ["All", "Live", "Upcoming", "Closed", "Listed"];
  const categories: ("All" | Category)[] = ["All", "Mainboard", "SME"];

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <IconTrend />
            </div>
            <div>
              <h1 className="text-base font-bold text-gray-900 leading-tight">Indian IPO Tracker</h1>
              <p className="text-[11px] text-gray-500">Live GMP, Subscription &amp; Allotment</p>
            </div>
          </div>
          <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            {filteredIpos.length} IPOs
          </span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-5 space-y-4">
        <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800">
          <IconAlert className="w-4 h-4 shrink-0 text-amber-600" />
          <span>Sample IPO data shown for preview. GMP figures are indicative only.</span>
        </div>

        <div className="relative">
          <IconSearch className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search IPO name or registrar (KFinTech, Link Intime...)"
            className="w-full h-11 pl-10 pr-10 rounded-xl bg-white border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              aria-label="Clear search"
            >
              <IconClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {statuses.map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                  statusFilter === s
                    ? "bg-gray-900 text-white"
                    : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCatFilter(c)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  catFilter === c
                    ? "bg-emerald-600 text-white"
                    : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {filteredIpos.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center">
            <p className="text-sm font-medium text-gray-700">No IPOs match your filter</p>
            <button
              onClick={() => {
                setSearch("");
                setStatusFilter("All");
                setCatFilter("All");
              }}
              className="mt-3 text-xs font-semibold text-emerald-600 hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredIpos.map((ipo) => (
              <IpoCard key={ipo.id} ipo={ipo} onCalculate={setSelectedIpo} />
            ))}
          </div>
        )}
      </main>

      {selectedIpo && (
        <CalculatorModal ipo={selectedIpo} onClose={() => setSelectedIpo(null)} />
      )}
    </div>
  );
}

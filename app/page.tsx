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
    id: "1",
    name: "Bharat GreenGrid Energy Ltd",
    category: "Mainboard",
    status: "Live",
    exchange: "NSE",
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
    retailSharesOffered: 4000000,
    retailSharesBid: 32000000,
  },
  {
    id: "2",
    name: "Sanjivani Diagnostics Ltd",
    category: "Mainboard",
    status: "Live",
    exchange: "NSE",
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
    retailSharesOffered: 2500000,
    retailSharesBid: 2000000,
  },
  {
    id: "3",
    name: "Veda Logistics Technologies Ltd",
    category: "Mainboard",
    status: "Upcoming",
    exchange: "NSE",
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
    retailAppsReserved: 9000,
    retailAppsApplied: 237600,
  },
];

/* =====================================================================
   2) HELPERS (calculations)
   ===================================================================== */

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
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
const fmtOneIn = (n: number) =>
  n <= 1.0001 ? "Sure allotment" : `1 in ${n >= 10 ? Math.round(n) : n.toFixed(1)}`;

function chanceTone(pct: number) {
  if (pct >= 50)
    return {
      text: "text-emerald-600",
      bar: "bg-emerald-500",
      soft: "bg-emerald-50 border-emerald-200",
    };
  if (pct >= 10)
    return {
      text: "text-amber-600",
      bar: "bg-amber-500",
      soft: "bg-amber-50 border-amber-200",
    };
  return {
    text: "text-rose-600",
    bar: "bg-rose-500",
    soft: "bg-rose-50 border-rose-200",
  };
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

function Svg({
  className = "w-5 h-5",
  children,
  sw = 2,
}: {
  className?: string;
  children: React.ReactNode;
  sw?: number;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
const IconSearch = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </Svg>
);
const IconClose = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </Svg>
);
const IconExternal = ({ className = "w-4 h-4" }: { className?: string }) => (
  <Svg className={className}>
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </Svg>
);
const IconTrend = ({ className }: { className?: string }) => (
  <Svg className={className} sw={2.5}>
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
    <polyline points="16 7 22 7 22 13" />
  </Svg>
);
const IconRefresh = ({ className = "w-4 h-4" }: { className?: string }) => (
  <Svg className={className}>
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </Svg>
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
        <span className="font-semibold text-slate-800">
          {has ? `${fmtNum(x)}x` : "—"}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div
          className={`
              h-full rounded-full ${x >= 1 ? "bg-emerald-500" : "bg-amber-400"}
            `}
          style={{ width: `${subBarWidth(x)}%` }}
        />
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div
      className={`
        rounded-2xl bg-white/10 backdrop-blur px-3.5 py-3 border border-white/15
      `}>
      <p className="text-[11px] text-emerald-50/80">{label}</p>
      <p className="text-lg font-bold text-white leading-tight mt-0.5">{value}</p>
      {sub && <p
        className={`
          text-[11px] text-emerald-50/80 truncate mt-0.5
        `}>{sub}</p>}
    </div>
  );
}

function RetailChanceBox({ ipo }: { ipo: Ipo }) {
  const c = getRetailChance(ipo);

  if (!c) {
    return (
      <div
        className={`
          rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3
        `}>
        <p
          className={`
            text-xs font-semibold text-slate-700
          `}>Retail allotment chance</p>
        <p className="text-[11px] text-slate-500 mt-0.5">
          Bidding shuru hone ke baad yahan dikhega.
        </p>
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
          <p
            className={`
              text-xs font-semibold text-slate-700
            `}>Retail allotment chance</p>
          <p className={`text-2xl font-extrabold leading-tight ${tone.text}`}>
            {fmtPctPlain(c.pct)}
          </p>
        </div>
        <div className="text-right">
          <p className={`text-sm font-bold ${tone.text}`}>{fmtOneIn(c.oneIn)}</p>
          <p className="text-[11px] text-slate-500">{fmtRatioX(c.ratio)} ratio</p>
        </div>
      </div>
      <div className="h-1.5 rounded-full bg-white/70 overflow-hidden mt-2.5">
        <div
          className={`h-full rounded-full ${tone.bar}`}
          style={{ width: `${Math.max(2, Math.min(100, c.pct))}%` }}
        />
      </div>
      <p className="text-[11px] text-slate-500 mt-2">{basisText}</p>
    </div>
  );
}

/* =====================================================================
   5) IPO CARD
   ===================================================================== */

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86400000;

function istToday(): number {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function closeTsOf(ipo: Ipo): number | null {
  if (ipo.closeTs) return ipo.closeTs;
  const m = ipo.closeDate.match(/^(\d{1,2})\s([A-Za-z]{3})/);
  if (!m) return null;
  const mi = MON.findIndex((x) => x.toLowerCase() === m[2].toLowerCase());
  if (mi < 0) return null;
  return Date.UTC(new Date(istToday()).getUTCFullYear(), mi, +m[1]);
}

/** 0 = aaj close, 1 = kal close ... (negative = close ho chuka) */
function daysToClose(ipo: Ipo): number | null {
  const c = closeTsOf(ipo);
  return c === null ? null : Math.round((c - istToday()) / DAY_MS);
}

/** Live IPO ke close hone me 3 din ya kam bache ho to chhota label */
function closesLabel(ipo: Ipo): { text: string; tone: string } | null {
  if (ipo.status !== "Live") return null;
  const d = daysToClose(ipo);
  if (d === null || d < 0 || d > 3) return null;
  const text = d === 0 ? "Closes today" : d === 1 ? "Closes in 1 day" : `Closes in ${d} days`;
  return { text, tone: d <= 1 ? "text-rose-600" : "text-amber-600" };
}

/** Retail allotment chance sirf last date se listing se pehle tak */
function allotmentChanceOpen(ipo: Ipo): boolean {
  if (ipo.status === "Closed") return true;
  if (ipo.status === "Live") return (daysToClose(ipo) ?? 1) <= 0;
  return false;
}

function gmpView(ipo: Ipo): { text: string; tone: string } {
  const known = ipo.gmpKnown || ipo.gmp !== 0;
  if (!known) return { text: "N/A", tone: "text-slate-500" };
  const g = getMetrics(ipo);
  const sign = ipo.gmp > 0 ? "+" : ipo.gmp < 0 ? "-" : "";
  return {
    text: `${sign}₹${fmtNum(Math.abs(ipo.gmp))} (${fmtPct(g.gainPct)})`,
    tone: ipo.gmp > 0 ? "text-emerald-600" : ipo.gmp < 0 ? "text-rose-600" : "text-slate-600",
  };
}

function InfoBox({
  label,
  value,
  tone = "text-slate-900",
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <p className="text-[10px] text-slate-500">{label}</p>
      <p className={`text-[13px] font-bold ${tone}`}>{value}</p>
    </div>
  );
}

function overallOf(ipo: Ipo): number {
  return ipo.overallSub && ipo.overallSub > 0 ? ipo.overallSub : 0;
}

function ListingPriceBox({ ipo }: { ipo: Ipo }) {
  const has = !!ipo.listedAt && ipo.listedAt > 0 && ipo.priceHigh > 0;
  if (!has) {
    return (
      <div className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
        <p className="text-xs font-semibold text-slate-700">Listing price</p>
        <p className="text-[11px] text-slate-500 mt-0.5">Abhi data available nahi hai.</p>
      </div>
    );
  }
  const price = ipo.listedAt as number;
  const pct = ((price - ipo.priceHigh) / ipo.priceHigh) * 100;
  const pos = pct > 0;
  const neg = pct < 0;
  const box = pos
    ? "bg-emerald-50 border-emerald-200"
    : neg
      ? "bg-rose-50 border-rose-200"
      : "bg-slate-50 border-slate-200";
  const text = pos ? "text-emerald-600" : neg ? "text-rose-600" : "text-slate-600";
  return (
    <div className={`mt-3 rounded-2xl border px-4 py-3 flex items-center justify-between ${box}`}>
      <div>
        <p className="text-xs font-semibold text-slate-700">Listing price</p>
        <p className={`text-xl font-extrabold leading-tight ${text}`}>{fmtMoney(price)}</p>
      </div>
      <div className="text-right">
        <p className={`text-lg font-extrabold ${text}`}>{fmtPct(pct)}</p>
        <p className="text-[11px] text-slate-500">vs issue {fmtMoney(ipo.priceHigh)}</p>
      </div>
    </div>
  );
}

function IpoCard({ ipo, onOpen }: { ipo: Ipo; onOpen: (i: Ipo) => void }) {
  const gv = gmpView(ipo);
  const over = overallOf(ipo);
  const closing = closesLabel(ipo);

  return (
    <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold text-slate-900 leading-snug">{ipo.name}</h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {ipo.category} · {ipo.exchange}
          </p>
        </div>
        <div className="shrink-0 flex flex-col items-end gap-1">
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[ipo.status]}`}
          >
            {ipo.status}
          </span>
          {closing && (
            <span className={`text-[10px] font-semibold ${closing.tone}`}>{closing.text}</span>
          )}
        </div>
      </div>

      {/* info grid */}
      <div className="grid grid-cols-3 gap-2 mt-3">
        <InfoBox label="Allotment date" value={ipo.allotmentDate || "TBA"} />
        <InfoBox label="Listing date" value={ipo.listingDate || "TBA"} />
        <InfoBox
          label="Subscription"
          value={over > 0 ? `${fmtNum(over)}x` : "—"}
          tone={over >= 1 ? "text-emerald-600" : over > 0 ? "text-amber-600" : "text-slate-900"}
        />
      </div>
      <div className="grid grid-cols-2 gap-2 mt-2">
        <InfoBox
          label="Price band"
          value={
            ipo.priceLow === ipo.priceHigh
              ? fmtMoney(ipo.priceHigh)
              : `₹${ipo.priceLow}–${ipo.priceHigh}`
          }
        />
        <InfoBox
          label="Issue size"
          value={ipo.issueSizeCr > 0 ? `₹${fmtNum(ipo.issueSizeCr)} Cr` : "—"}
        />
      </div>

      <div className="flex items-center justify-between mt-3 text-[12px]">
        {ipo.status !== "Listed" ? (
          <div>
            <span className="text-slate-500">GMP </span>
            <span className={`font-bold ${gv.tone}`}>{gv.text}</span>
          </div>
        ) : (
          <span />
        )}
        <div className="text-slate-500">
          {ipo.openDate} → {ipo.closeDate}
        </div>
      </div>

      {ipo.status === "Listed" && <ListingPriceBox ipo={ipo} />}

      <div className="flex gap-2 mt-4">
        <button
          type="button"
          onClick={() => onOpen(ipo)}
          className={`
            flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl
            bg-emerald-600 text-white text-sm font-semibold py-2.5 active:scale-[0.98]
          `}
        >
          View
        </button>
        {(ipo.status === "Closed" || ipo.status === "Listed") && (
          <a
            href={ipo.allotmentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`
              flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl
              border border-slate-300 text-slate-700 text-sm font-semibold py-2.5
            `}
          >
            Allotment <IconExternal />
          </a>
        )}
      </div>
    </div>
  );
}

/* =====================================================================
   6) CALCULATOR SHEET
   ===================================================================== */

const RETAIL_MAX = 200000; // Retail limit: up to Rs 2 lakh
const SNII_MAX = 1000000; // sNII: Rs 2 lakh - 10 lakh

function lotLimits(ipo: Ipo, inv: Investor) {
  const amt = Math.max(1, ipo.priceHigh * Math.max(1, ipo.lotSize));
  const retailMax = Math.max(1, Math.floor(RETAIL_MAX / amt));
  const sniiMin = retailMax + 1;
  const sniiMax = Math.max(sniiMin, Math.floor(SNII_MAX / amt));
  const bniiMin = sniiMax + 1;
  if (inv === "Retail") return { min: 1, max: retailMax };
  if (inv === "sNII") return { min: sniiMin, max: sniiMax };
  return { min: bniiMin, max: bniiMin + 200 };
}

function DetailSheet({ ipo, onClose }: { ipo: Ipo; onClose: () => void }) {
  const [inv, setInv] = useState<Investor>("Retail");
  const [lots, setLots] = useState(1);
  const m = getMetrics(ipo);
  const listed = ipo.status === "Listed";
  const hasLot = ipo.lotSize > 0;
  const lim = hasLot ? lotLimits(ipo, inv) : { min: 1, max: 1 };
  const safeLots = Math.min(lim.max, Math.max(lim.min, lots));
  const shares = safeLots * ipo.lotSize;
  const invest = shares * ipo.priceHigh;
  const profit = shares * ipo.gmp;
  const gv = gmpView(ipo);
  const over = overallOf(ipo);
  const hasSub = over > 0 || ipo.retailSub > 0 || ipo.sniiSub > 0 || ipo.bniiSub > 0;
  const chanceOpen = allotmentChanceOpen(ipo);
  const closing = closesLabel(ipo);

  const pickInv = (i: Investor) => {
    setInv(i);
    setLots(lotLimits(ipo, i).min);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/50"
      />
      <div
        className={`
          relative w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white
          rounded-t-3xl sm:rounded-3xl p-5 shadow-xl
        `}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">{ipo.name}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {ipo.category} · {ipo.exchange} · {ipo.status}
              {closing ? ` · ${closing.text}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 p-1.5 rounded-full bg-slate-100 text-slate-600"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>

        {listed && <ListingPriceBox ipo={ipo} />}

        {/* poori detail */}
        <div className="grid grid-cols-2 gap-2 mt-4">
          <InfoBox
            label="Price band"
            value={
              ipo.priceLow === ipo.priceHigh
                ? fmtMoney(ipo.priceHigh)
                : `₹${ipo.priceLow}–${ipo.priceHigh}`
            }
          />
          <InfoBox
            label="Issue size"
            value={ipo.issueSizeCr > 0 ? `₹${fmtNum(ipo.issueSizeCr)} Cr` : "—"}
          />
          <InfoBox label="Lot size" value={hasLot ? `${fmtNum(ipo.lotSize)} shares` : "—"} />
          <InfoBox label="Min investment" value={hasLot ? fmtMoney(m.lotAmount) : "—"} />
          <InfoBox label="Open → Close" value={`${ipo.openDate} → ${ipo.closeDate}`} />
          <InfoBox label="Allotment date" value={ipo.allotmentDate || "TBA"} />
          <InfoBox label="Listing date" value={ipo.listingDate || "TBA"} />
          {!listed ? (
            <InfoBox label="GMP" value={gv.text} tone={gv.tone} />
          ) : (
            <InfoBox label="Exchange" value={ipo.exchange} />
          )}
        </div>

        {/* subscription */}
        {hasSub && (
          <div className="mt-4 rounded-2xl border border-slate-200 px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700">Subscription</p>
              {over > 0 && (
                <p className="text-xs font-bold text-slate-800">Overall {fmtNum(over)}x</p>
              )}
            </div>
            <SubBar label="Retail" x={ipo.retailSub} />
            <SubBar label="sNII" x={ipo.sniiSub} />
            <SubBar label="bNII" x={ipo.bniiSub} />
          </div>
        )}

        {/* calculator (list ho chuke IPO ke liye nahi) */}
        {!listed && hasLot && (
          <>
            <div className="grid grid-cols-3 gap-1.5 mt-4 p-1 rounded-xl bg-slate-100">
              {(["Retail", "sNII", "bNII"] as Investor[]).map((i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => pickInv(i)}
                  className={`rounded-lg py-1.5 text-xs font-semibold ${
                    inv === i ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"
                  }`}
                >
                  {i}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between mt-4">
              <div>
                <p className="text-xs font-semibold text-slate-700">Lots</p>
                <p className="text-[11px] text-slate-500">
                  {fmtNum(ipo.lotSize)} shares / lot
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setLots(Math.max(lim.min, safeLots - 1))}
                  className="w-9 h-9 rounded-full bg-slate-100 text-lg font-bold text-slate-700"
                >
                  −
                </button>
                <span className="w-10 text-center text-lg font-bold text-slate-900">
                  {safeLots}
                </span>
                <button
                  type="button"
                  onClick={() => setLots(Math.min(lim.max, safeLots + 1))}
                  className="w-9 h-9 rounded-full bg-slate-100 text-lg font-bold text-slate-700"
                >
                  +
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mt-4">
              <InfoBox label="Shares" value={fmtNum(shares)} />
              <InfoBox label="Investment" value={fmtMoney(invest)} />
              <InfoBox label="Est. listing price" value={fmtMoney(m.listingPrice)} />
              <InfoBox
                label="Est. profit (GMP)"
                value={`${profit > 0 ? "+" : ""}${fmtMoney(profit)}`}
                tone={profit > 0 ? "text-emerald-600" : profit < 0 ? "text-rose-600" : "text-slate-700"}
              />
            </div>
          </>
        )}
        {!listed && !hasLot && (
          <p className="text-[11px] text-slate-500 mt-4 rounded-xl bg-slate-50 px-3 py-2">
            Lot size abhi available nahi hai, isliye calculator nahi dikh raha.
          </p>
        )}

        {/* retail allotment chance: last date se listing se pehle tak */}
        {!listed && (inv === "Retail" || !hasLot) && (
          <div className="mt-4">
            {chanceOpen ? (
              <RetailChanceBox ipo={ipo} />
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
                <p className="text-xs font-semibold text-slate-700">Retail allotment chance</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Ye IPO ke last date se listing tak dikhega, jab subscription final ho jaye.
                </p>
              </div>
            )}
          </div>
        )}

        <p className="text-[10px] text-slate-400 mt-4">
          GMP grey market ka anumaan hai, guarantee nahi. Investment se pehle khud research karein.
        </p>
      </div>
    </div>
  );
}

function TopRetailSection({
  items,
  onOpen,
}: {
  items: Ipo[];
  onOpen: (i: Ipo) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section className="mb-4">
      <div className="flex items-center gap-2 mb-2">
        <IconTrend className="w-4 h-4 text-emerald-600" />
        <h2 className="text-sm font-bold text-slate-900">Top subscribed (Retail)</h2>
      </div>
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden">
        {items.map((ipo, idx) => (
          <button
            key={ipo.id}
            type="button"
            onClick={() => onOpen(ipo)}
            className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-slate-50"
          >
            <span
              className={`shrink-0 w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center ${
                idx === 0 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"
              }`}
            >
              {idx + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-slate-900 truncate">{ipo.name}</p>
              <p className="text-[11px] text-slate-500">
                {ipo.category} · {fmtMoney(ipo.priceHigh)} · {ipo.status}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-sm font-extrabold text-emerald-600">{fmtNum(ipo.retailSub)}x</p>
              <p className="text-[10px] text-slate-500">retail</p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

/* =====================================================================
   7) PAGE
   ===================================================================== */

const STATUS_FILTERS: Array<"All" | Status> = ["All", "Live", "Upcoming", "Closed", "Listed"];
const CATEGORY_FILTERS: Array<"All" | Category> = ["All", "Mainboard", "SME"];

export default function Home() {
  const [ipos, setIpos] = useState<Ipo[]>(SAMPLE_IPOS);
  const [usingSample, setUsingSample] = useState(true);
  const [loading, setLoading] = useState(true);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [status, setStatus] = useState<"All" | Status>("All");
  const [category, setCategory] = useState<"All" | Category>("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Ipo | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/ipos", { cache: "no-store" });
      const data = (await res.json()) as {
        ipos?: Ipo[];
        warnings?: string[];
        updatedAt?: string;
      };
      setWarnings(data.warnings ?? []);
      setUpdatedAt(data.updatedAt ?? null);
      if (data.ipos && data.ipos.length > 0) {
        setIpos(data.ipos);
        setUsingSample(false);
      } else {
        setIpos(SAMPLE_IPOS);
        setUsingSample(true);
      }
    } catch (e) {
      setWarnings([(e as Error).message]);
      setIpos(SAMPLE_IPOS);
      setUsingSample(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ipos.filter(
      (i) =>
        (status === "All" || i.status === status) &&
        (category === "All" || i.category === category) &&
        (!q || i.name.toLowerCase().includes(q)),
    );
  }, [ipos, status, category, query]);

  const liveCount = ipos.filter((i) => i.status === "Live").length;
  const upcomingCount = ipos.filter((i) => i.status === "Upcoming").length;
  const gmps = ipos.filter(
    (i) => (i.status === "Live" || i.status === "Upcoming") && i.gmp !== 0,
  );
  const bestGmp = gmps.length
    ? gmps.reduce((a, b) => (getMetrics(b).gainPct > getMetrics(a).gainPct ? b : a))
    : null;
  // Retail me sabse zyada subscribe hue (abhi list nahi hue) IPOs
  const topRetail = ipos
    .filter((i) => (i.status === "Live" || i.status === "Closed") && i.retailSub > 0)
    .sort((x, y) => y.retailSub - x.retailSub)
    .slice(0, 5);

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">
      <header
        className={`
          bg-gradient-to-br from-emerald-600 to-teal-700 text-white px-4 pt-6 pb-5
        `}
      >
        <div className="mx-auto max-w-3xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <IconTrend className="w-6 h-6" />
              <h1 className="text-xl font-extrabold">IPO Tracker</h1>
            </div>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="p-2 rounded-full bg-white/15 disabled:opacity-60"
              aria-label="Refresh"
            >
              <IconRefresh className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
          <p className="text-xs text-emerald-50/80 mt-1">
            {usingSample
              ? "Sample data dikh raha hai (NSE se data nahi aaya)"
              : `Live NSE data${updatedAt ? ` · ${new Date(updatedAt).toLocaleTimeString("en-IN")}` : ""}`}
          </p>

          <div className="grid grid-cols-3 gap-2 mt-4">
            <Stat label="Live now" value={String(liveCount)} />
            <Stat label="Upcoming" value={String(upcomingCount)} />
            <Stat
              label="Best GMP"
              value={bestGmp ? fmtPct(getMetrics(bestGmp).gainPct) : "—"}
              sub={bestGmp?.name}
            />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-4">
        <TopRetailSection items={topRetail} onOpen={setSelected} />
        <div className="relative">
          <IconSearch className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="IPO search karein..."
            className={`
              w-full rounded-2xl bg-white border border-slate-200 pl-10 pr-4 py-2.5
              text-sm outline-none focus:border-emerald-500
            `}
          />
        </div>

        <div className="flex gap-2 overflow-x-auto mt-3 pb-1">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border ${
                status === s
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-white text-slate-600 border-slate-200"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto mt-2 pb-1">
          {CATEGORY_FILTERS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border ${
                category === c
                  ? "bg-slate-800 text-white border-slate-800"
                  : "bg-white text-slate-600 border-slate-200"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {warnings.length > 0 && (
          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-3">
            {warnings[0]}
          </p>
        )}

        <div className="grid gap-3 mt-4 sm:grid-cols-2">
          {filtered.map((ipo) => (
            <IpoCard key={ipo.id} ipo={ipo} onOpen={setSelected} />
          ))}
        </div>

        {filtered.length === 0 && (
          <p className="text-center text-sm text-slate-500 py-10">
            Koi IPO nahi mila.
          </p>
        )}
      </div>

      {selected && <DetailSheet ipo={selected} onClose={() => setSelected(null)} />}
    </main>
  );
         }

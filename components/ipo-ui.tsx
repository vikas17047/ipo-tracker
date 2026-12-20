"use client";

import Link from "next/link";
import { useState } from "react";
import { useIpos } from "@/components/ipo-provider";
import type { Ipo, Status, Investor } from "@/lib/types";
import {
  fmtMoney,
  fmtNum,
  fmtPct,
  getMetrics,
  issueSizeText,
  overallOf,
  daysToClose,
  closesLabel,
} from "@/lib/format";
export {
  inr,
  fmtMoney,
  fmtNum,
  fmtPct,
  getMetrics,
  issueSizeText,
  overallOf,
  MON,
  DAY_MS,
  istToday,
  closeTsOf,
  daysToClose,
  closesLabel,
} from "@/lib/format";


/* =====================================================================
   2) HELPERS (calculations)
   ===================================================================== */

/**
 * RETAIL ALLOTMENT CHANCE
 *   Chance = Total Reserved Applications ÷ Total Applications Applied
 *
 * Data jo available ho, usi se calculate hota hai (best -> basic):
 *   1. Applications  : retailAppsReserved ÷ retailAppsApplied
 *   2. Shares        : retailSharesOffered ÷ retailSharesBid
 *   3. Subscription  : 1 ÷ retailSub   (jaise 8x subscribed => 1/8)
 */
export interface RetailChance {
  reserved: number;
  applied: number;
  ratio: number; // result of reserved ÷ applied, max 1
  pct: number; // ratio * 100
  oneIn: number; // 1 ÷ ratio
  /** applications = asli count; estimate = lots se andaza (asli chance isse thoda zyada); subscription = sirf x se */
  basis: "applications" | "estimate" | "subscription";
  verified: boolean; // 2+ sources ne same application count diya
  sources: string[];
}

export function getRetailChance(ipo: Ipo): RetailChance | null {
  let reserved = 0;
  let applied = 0;
  let basis: RetailChance["basis"] = "subscription";
  let verified = false;
  let sources: string[] = [];

  if (ipo.retailAppsReserved && ipo.retailAppsApplied) {
    reserved = ipo.retailAppsReserved;
    applied = ipo.retailAppsApplied;
    basis = "applications";
    verified = !!ipo.retailAppsVerified;
    sources = ipo.retailAppsSources ?? ["nse"];
  } else if (ipo.retailSharesOffered && ipo.retailSharesBid) {
    // shares ratio = lots ratio. Applications <= lots, isliye asli chance isse kam nahi hoga
    reserved = ipo.retailSharesOffered;
    applied = ipo.retailSharesBid;
    basis = "estimate";
  } else if (ipo.retailSub > 0) {
    reserved = 1;
    applied = ipo.retailSub;
    basis = "subscription";
  } else {
    return null;
  }

  const ratio = Math.min(1, reserved / applied);
  return { reserved, applied, ratio, pct: ratio * 100, oneIn: 1 / ratio, basis, verified, sources };
}

export const fmtRatioX = (r: number) => `${r >= 0.1 ? r.toFixed(2) : r.toFixed(3)}x`;
export const fmtPctPlain = (p: number) => `${p >= 10 ? p.toFixed(1) : p.toFixed(2)}%`;
export const fmtOneIn = (n: number) =>
  n <= 1.0001 ? "Sure allotment" : `1 in ${n >= 10 ? Math.round(n) : n.toFixed(1)}`;

export function chanceTone(pct: number) {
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
export function subBarWidth(x: number): number {
  if (x <= 0) return 0;
  if (x <= 1) return x * 50;
  return Math.min(100, 50 + Math.log10(x) * 25);
}

export const STATUS_STYLE: Record<Status, string> = {
  Live: "bg-emerald-100 text-emerald-700",
  Upcoming: "bg-sky-100 text-sky-700",
  Closed: "bg-amber-100 text-amber-700",
  Listed: "bg-slate-200 text-slate-600",
};

/* =====================================================================
   3) ICONS
   ===================================================================== */

export function Svg({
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
export const IconSearch = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </Svg>
);
export const IconClose = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </Svg>
);
export const IconExternal = ({ className = "w-4 h-4" }: { className?: string }) => (
  <Svg className={className}>
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </Svg>
);
export const IconTrend = ({ className }: { className?: string }) => (
  <Svg className={className} sw={2.5}>
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
    <polyline points="16 7 22 7 22 13" />
  </Svg>
);
export const IconRefresh = ({ className = "w-4 h-4" }: { className?: string }) => (
  <Svg className={className}>
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </Svg>
);

/* =====================================================================
   4) SMALL UI PIECES
   ===================================================================== */

export function SubBar({ label, x }: { label: string; x: number }) {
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

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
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

export function RetailChanceBox({ ipo }: { ipo: Ipo }) {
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
      : c.basis === "estimate"
        ? `~${fmtNum(Math.floor(c.reserved / Math.max(1, ipo.lotSize || 1)))} reserved ÷ ~${fmtNum(Math.round(c.applied / Math.max(1, ipo.lotSize || 1)))} lots bid`
        : `1 ÷ ${fmtNum(c.applied)}x retail subscription`;
  const srcText =
    c.basis === "applications"
      ? c.verified
        ? `✓ Verified: ${c.sources.join(" + ")}`
        : `1 source (${c.sources.join(", ")}), verify nahi hua`
      : "Approx: application count nahi mila, lots se andaza. Asli chance isse thoda zyada ho sakta hai.";
  const liveAt = ipo.retailLiveAt
    ? new Date(ipo.retailLiveAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })
    : null;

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
      <p className={`text-[10px] mt-0.5 ${c.basis === "applications" && c.verified ? "text-emerald-700" : "text-slate-400"}`}>
        {srcText}
        {liveAt ? ` · update ${liveAt} IST` : ""}
      </p>
    </div>
  );
}

/* =====================================================================
   5) IPO CARD
   ===================================================================== */

/** Retail allotment chance sirf last date se listing se pehle tak */
export function allotmentChanceOpen(ipo: Ipo): boolean {
  if (ipo.status === "Closed") return true;
  if (ipo.status === "Live") return (daysToClose(ipo) ?? 1) <= 0;
  return false;
}

export function InfoBox({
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

export function ListingPriceBox({ ipo }: { ipo: Ipo }) {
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

export function IpoCard({ ipo }: { ipo: Ipo }) {
    const over = overallOf(ipo);
  const closing = closesLabel(ipo);

  return (
    <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold text-slate-900 leading-snug">
            <Link href={`/ipo/${ipo.slug}`}>{ipo.name}</Link>
          </h3>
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
        <InfoBox label="Issue size" value={issueSizeText(ipo)} />
      </div>

      <div className="mt-3 text-[12px] text-slate-500">
        {ipo.openDate} → {ipo.closeDate}
      </div>

      {ipo.status === "Listed" && <ListingPriceBox ipo={ipo} />}

      <div className="flex gap-2 mt-4">
        <Link
          href={`/ipo/${ipo.slug}`}
          aria-label={`${ipo.name} IPO details aur allotment`}
          className={`
            flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl
            bg-emerald-600 text-white text-sm font-semibold py-2.5 active:scale-[0.98]
          `}
        >
          View
        </Link>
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

export const RETAIL_MAX = 200000; // Retail limit: up to Rs 2 lakh
export const SNII_MAX = 1000000; // sNII: Rs 2 lakh - 10 lakh

export function lotLimits(ipo: Ipo, inv: Investor) {
  const amt = Math.max(1, ipo.priceHigh * Math.max(1, ipo.lotSize));
  const retailMax = Math.max(1, Math.floor(RETAIL_MAX / amt));
  const sniiMin = retailMax + 1;
  const sniiMax = Math.max(sniiMin, Math.floor(SNII_MAX / amt));
  const bniiMin = sniiMax + 1;
  if (inv === "Retail") return { min: 1, max: retailMax };
  if (inv === "sNII") return { min: sniiMin, max: sniiMax };
  return { min: bniiMin, max: bniiMin + 200 };
}


export function BreakupTable({ ipo }: { ipo: Ipo }) {
  const rows = ipo.breakup;
  if (!rows || rows.length === 0) return null;
  return (
    <div className="mt-3 rounded-2xl border border-slate-200 overflow-hidden">
      <p className="text-xs font-semibold text-slate-700 px-4 pt-3">Subscription breakup (shares)</p>
      <div className="overflow-x-auto">
        <table className="w-full text-[12px] mt-2">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-[11px]">
              <th className="text-left font-semibold px-4 py-2">Category</th>
              <th className="text-right font-semibold px-2 py-2">Reserved</th>
              <th className="text-right font-semibold px-2 py-2">Applied</th>
              <th className="text-right font-semibold px-4 py-2">Times</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
                    <tr
                key={r.label}
                className={`border-t border-slate-100 ${r.label === "Total" ? "font-bold bg-slate-50" : ""}`}
              >
                <td className="text-left px-4 py-2 text-slate-800">{r.label}</td>
                <td className="text-right px-2 py-2 text-slate-700">{r.offered > 0 ? fmtNum(r.offered) : "—"}</td>
                <td className="text-right px-2 py-2 text-slate-700">{r.bid > 0 ? fmtNum(r.bid) : "—"}</td>
                <td
                  className={`text-right px-4 py-2 font-semibold ${
                    r.times >= 1 ? "text-emerald-600" : r.times > 0 ? "text-amber-600" : "text-slate-500"
                  }`}
                >
                  {r.times > 0 ? `${fmtNum(r.times)}x` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Subscription ke upar wale bars: breakup table se hi bante hain, isliye dono hamesha mel khate hain */
export function SubscriptionBars({ ipo }: { ipo: Ipo }) {
  const rows = (ipo.breakup ?? []).filter((r) => r.label !== "Total" && r.label !== "Employee" && r.times > 0);
  if (rows.length > 0) {
    const name: Record<string, string> = {
      QIB: "QIB",
      bNII: "bNII (Big HNI, above ₹10 lakh)",
      sNII: "sNII (Small HNI, ₹2–10 lakh)",
      NII: "NII (HNI)",
      Retail: "Retail",
    };
    return (
      <>
        {rows.map((r) => (
          <SubBar key={r.label} label={name[r.label] ?? r.label} x={r.times} />
        ))}
      </>
    );
  }
  // Breakup nahi mila: jo category figures hain wahi dikhao (khali ho to "—")
  return (
    <>
      <SubBar label="QIB" x={ipo.qibSub ?? 0} />
      <SubBar label="bNII (Big HNI, above ₹10 lakh)" x={ipo.bniiSub} />
      <SubBar label="sNII (Small HNI, ₹2–10 lakh)" x={ipo.sniiSub} />
      <SubBar label="Retail" x={ipo.retailSub} />
    </>
  );
}

/** Retail subscription APPLICATIONS ke hisaab se (shares wale subscription se alag) */
export function RetailAppsBox({ ipo }: { ipo: Ipo }) {
  let reserved = 0;
  let applied = 0;
  let exact = false;
  if (ipo.retailAppsReserved && ipo.retailAppsApplied) {
    reserved = ipo.retailAppsReserved;
    applied = ipo.retailAppsApplied;
    exact = true;
  } else if (ipo.lotSize > 0 && ipo.retailSharesOffered && ipo.retailSharesBid) {
    reserved = Math.floor(ipo.retailSharesOffered / ipo.lotSize);
    applied = Math.round(ipo.retailSharesBid / ipo.lotSize);
  }
  if (!(reserved > 0) || !(applied > 0)) return null;
  const times = Math.round((applied / reserved) * 100) / 100;
  const verified = exact && !!ipo.retailAppsVerified;
  return (
    <div className="mt-3 rounded-2xl border border-slate-200 px-4 py-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-700">
          Retail subscription (by applications){exact ? "" : " · approx"}
        </p>
        <p className={`text-xs font-bold ${times >= 1 ? "text-emerald-600" : "text-amber-600"}`}>
          {fmtNum(times)}x
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 mt-2">
        <InfoBox label="Reserved applications" value={fmtNum(reserved)} />
        <InfoBox label={exact ? "Applied applications" : "Lots bid (approx)"} value={fmtNum(applied)} />
      </div>
      {exact ? (
        <p className={`text-[10px] mt-2 ${verified ? "text-emerald-700" : "text-slate-400"}`}>
          {verified
            ? `✓ ${(ipo.retailAppsSources ?? []).join(" + ")} ne same count diya`
            : `Source: ${(ipo.retailAppsSources ?? ["nse"]).join(", ")} (abhi sirf 1 source, verify nahi hua)`}
        </p>
      ) : (
        <p className="text-[10px] text-slate-400 mt-2">
          Application count kisi source se nahi mila, isliye ye lots (retail shares ÷ lot size) se andaza hai.
          Ek application me 1-13 lots ho sakte hain, isliye asli applications isse kam hongi.
        </p>
      )}
      {ipo.retailSubDisagree && (
        <p className="text-[10px] text-amber-600 mt-1">
          Sources ke retail numbers thode alag hain; sabse taaza (bada) number dikha rahe hain.
        </p>
      )}
    </div>
  );
}

/** Server ka data 60s purana ho sakta hai: page khula ho to provider ka live data use karo */
export function LiveIpoDetail({ ipo }: { ipo: Ipo }) {
  const { ipos, usingSample } = useIpos();
  const live = !usingSample ? ipos.find((i) => i.slug === ipo.slug) : undefined;
  return <IpoDetailBody ipo={live ?? ipo} />;
}

export function IpoDetailBody({ ipo }: { ipo: Ipo }) {
  const [inv, setInv] = useState<Investor>("Retail");
  const [lots, setLots] = useState(1);
  const m = getMetrics(ipo);
  const listed = ipo.status === "Listed";
  const hasLot = ipo.lotSize > 0;
  const lim = hasLot ? lotLimits(ipo, inv) : { min: 1, max: 1 };
  const safeLots = Math.min(lim.max, Math.max(lim.min, lots));
  const shares = safeLots * ipo.lotSize;
    const invest = shares * ipo.priceHigh;
  const over = overallOf(ipo);
  const hasSub = over > 0 || (ipo.qibSub ?? 0) > 0 || ipo.retailSub > 0 || ipo.sniiSub > 0 || ipo.bniiSub > 0;
  const chanceOpen = allotmentChanceOpen(ipo);
  const closing = closesLabel(ipo);

  const pickInv = (i: Investor) => {
    setInv(i);
    setLots(lotLimits(ipo, i).min);
  };

  return (
    <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[ipo.status]}`}>
            {ipo.status}
          </span>
          {closing && <span className={`text-[11px] font-semibold ${closing.tone}`}>{closing.text}</span>}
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
          <InfoBox label="Issue size" value={issueSizeText(ipo)} />
          <InfoBox label="Lot size" value={hasLot ? `${fmtNum(ipo.lotSize)} shares` : "—"} />
          <InfoBox label="Min investment" value={hasLot ? fmtMoney(m.lotAmount) : "—"} />
          <InfoBox label="Open → Close" value={`${ipo.openDate} → ${ipo.closeDate}`} />
          <InfoBox label="Allotment date" value={ipo.allotmentDate || "TBA"} />
          <InfoBox label="Listing date" value={ipo.listingDate || "TBA"} />
          <InfoBox label="Exchange" value={ipo.exchange} />
        </div>

        {/* subscription: breakup table se hi bars bante hain */}
        <div className="mt-4 rounded-2xl border border-slate-200 px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-700">Subscription</p>
            {over > 0 && <p className="text-xs font-bold text-slate-800">Overall {fmtNum(over)}x</p>}
          </div>
          <SubscriptionBars ipo={ipo} />
          {!hasSub && (
            <p className="text-[11px] text-slate-500">
              Bidding shuru hone ke baad (ya data milte hi) yahan dikhega.
            </p>
          )}
        </div>

        <BreakupTable ipo={ipo} />
        <RetailAppsBox ipo={ipo} />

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
          Investment se pehle khud research karein. Ye jaankari sirf information ke liye hai.
        </p>
      </div>
    </div>
  );
}

export function TopRetailSection({ items }: { items: Ipo[] }) {
  if (items.length === 0) return null;
  return (
    <section className="mb-4">
      <div className="flex items-center gap-2 mb-2">
        <IconTrend className="w-4 h-4 text-emerald-600" />
        <h2 className="text-sm font-bold text-slate-900">Top subscribed (Retail)</h2>
      </div>
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden">
        {items.map((ipo, idx) => (
          <Link
            key={ipo.id}
            href={`/ipo/${ipo.slug}`}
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
          </Link>
        ))}
      </div>
    </section>
  );
}

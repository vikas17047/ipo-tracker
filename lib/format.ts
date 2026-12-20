import type { Ipo } from "./types";

// Pure helpers (server aur client dono me chalte hain -- yahan "use client" nahi hai)

export const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
export const fmtMoney = (n: number) => inr.format(n);
export const fmtNum = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function fmtPct(n: number): string {
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
}

export function getLotAmount(ipo: Ipo): number {
  return ipo.priceHigh * ipo.lotSize;
}

export function overallOf(ipo: Ipo): number {
  return ipo.overallSub && ipo.overallSub > 0 ? ipo.overallSub : 0;
}

export const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const DAY_MS = 86400000;

export function istToday(): number {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function closeTsOf(ipo: Ipo): number | null {
  if (ipo.closeTs) return ipo.closeTs;
  const m = ipo.closeDate.match(/^(\d{1,2})\s([A-Za-z]{3})/);
  if (!m) return null;
  const mi = MON.findIndex((x) => x.toLowerCase() === m[2].toLowerCase());
  if (mi < 0) return null;
  return Date.UTC(new Date(istToday()).getUTCFullYear(), mi, +m[1]);
}

/** 0 = aaj close, 1 = kal close ... (negative = close ho chuka) */
export function daysToClose(ipo: Ipo): number | null {
  const c = closeTsOf(ipo);
  return c === null ? null : Math.round((c - istToday()) / DAY_MS);
}

/** Live IPO ke close hone me 3 din ya kam bache ho to chhota label */
export function closesLabel(ipo: Ipo): { text: string; tone: string } | null {
  if (ipo.status !== "Live") return null;
  const d = daysToClose(ipo);
  if (d === null || d < 0 || d > 3) return null;
  const text = d === 0 ? "Closes today" : d === 1 ? "Closes in 1 day" : `Closes in ${d} days`;
  return { text, tone: d <= 1 ? "text-rose-600" : "text-amber-600" };
}

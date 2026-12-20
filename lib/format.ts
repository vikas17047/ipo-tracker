import type { Ipo, Status } from "./types";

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

export function getMetrics(ipo: Ipo) {
  const lotAmount = ipo.priceHigh * ipo.lotSize;
  return { lotAmount };
}

/** Issue size ka text. Sirf ek source se mila ho (pakka nahi) to "~" lagta hai. */
export function issueSizeText(ipo: Ipo): string {
  if (!(ipo.issueSizeCr > 0)) return "—";
  const approx = ipo.issueSizeVerified === false ? "~" : "";
  return `${approx}₹${fmtNum(ipo.issueSizeCr)} Cr`;
}

export function overallOf(ipo: Ipo): number {
  if (ipo.overallSub && ipo.overallSub > 0) return ipo.overallSub;
  // "Total" row na mile to breakup ke shares se nikalo (total bid / total offered)
  const rows = (ipo.breakup ?? []).filter((r) => r.label !== "Total");
  const offered = rows.reduce((s, r) => s + (r.offered > 0 ? r.offered : 0), 0);
  const bid = rows.reduce((s, r) => s + (r.bid > 0 ? r.bid : 0), 0);
  if (offered > 0 && bid > 0) return Math.round((bid / offered) * 100) / 100;
  // Breakup bhi na ho to jo category figures hain unme sabse bada (sirf dikhane ke liye, blank se behtar)
  const cats = [ipo.qibSub ?? 0, ipo.bniiSub, ipo.sniiSub, ipo.retailSub].filter((x) => x > 0);
  return cats.length ? Math.max(...cats) : 0;
}

export const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const DAY_MS = 86400000;

export function istToday(): number {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Dates ke hisaab se asli status (aaj ki IST date se).
 * Feed purani ho ya cache me ho, tab bhi band ho chuka IPO "Closed" me aur
 * list ho chuka IPO "Listed" me chala jata hai.
 */
export function effectiveStatus(i: Ipo): Status {
  if (i.status === "Listed") return "Listed";
  const today = istToday();
  if (i.listingTs && today >= i.listingTs) return "Listed";
  if (i.closeTs && today > i.closeTs) return "Closed";
  if (i.openTs && today < i.openTs) return "Upcoming";
  if (i.openTs && i.closeTs && today >= i.openTs && today <= i.closeTs) return "Live";
  return i.status;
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

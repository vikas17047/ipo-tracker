import { fmtNum, getMetrics, gmpView, overallOf } from "./format";
import type { Ipo } from "./types";

/**
 * Sirf wahi facts likhte hain jo confirm hain. Issue size / lot size blank ho to
 * text me aata hi nahi (galat number Google me chhap jaye isse behtar hai).
 */
export function priceBandText(ipo: Ipo): string {
  if (ipo.priceHigh <= 0) return "";
  return ipo.priceLow === ipo.priceHigh ? `₹${ipo.priceHigh}` : `₹${ipo.priceLow} to ₹${ipo.priceHigh}`;
}

export function seoTitle(ipo: Ipo): string {
  const tag =
    ipo.status === "Listed"
      ? "Listing Price, GMP & Details"
      : ipo.status === "Upcoming"
        ? "Date, Price Band, GMP & Details"
        : "GMP Today, Subscription, Allotment & Listing Date";
  return `${ipo.name} IPO ${tag}`;
}

export function seoDescription(ipo: Ipo): string {
  const parts: string[] = [];
  const band = priceBandText(ipo);
  parts.push(`${ipo.name} ${ipo.category} IPO (${ipo.exchange}) is ${ipo.status.toLowerCase()}.`);
  if (ipo.openDate !== "TBA" && ipo.closeDate !== "TBA") parts.push(`Opens ${ipo.openDate}, closes ${ipo.closeDate}.`);
  if (band) parts.push(`Price band ${band}.`);
  if (ipo.issueSizeCr > 0) parts.push(`Issue size ₹${fmtNum(ipo.issueSizeCr)} Cr.`);
  if (ipo.status === "Live" || ipo.status === "Upcoming") {
    const g = gmpView(ipo);
    if (g.text !== "N/A") parts.push(`GMP ${g.text}.`);
  }
  parts.push("Check subscription status, allotment date and listing date.");
  return parts.join(" ");
}

export interface Faq {
  q: string;
  a: string;
}

export function faqFor(ipo: Ipo): Faq[] {
  const out: Faq[] = [];
  const band = priceBandText(ipo);
  const m = getMetrics(ipo);

  if (ipo.openDate !== "TBA" && ipo.closeDate !== "TBA")
    out.push({
      q: `When does the ${ipo.name} IPO open and close?`,
      a: `The ${ipo.name} IPO opens on ${ipo.openDate} and closes on ${ipo.closeDate}. Allotment is expected on ${ipo.allotmentDate || "TBA"} and listing on ${ipo.listingDate || "TBA"} on ${ipo.exchange}.`,
    });
  if (band)
    out.push({
      q: `What is the price band of ${ipo.name} IPO?`,
      a: `The price band is ${band} per share${ipo.lotSize > 0 ? `, with a lot size of ${fmtNum(ipo.lotSize)} shares (minimum investment ₹${fmtNum(m.lotAmount)})` : ""}.`,
    });
  if (ipo.issueSizeCr > 0)
    out.push({
      q: `What is the issue size of ${ipo.name} IPO?`,
      a: `The total issue size is about ₹${fmtNum(ipo.issueSizeCr)} crore, cross-checked from ${ipo.issueSizeSources?.length ?? 2}+ sources.`,
    });
  if (ipo.status !== "Listed") {
    const g = gmpView(ipo);
    out.push({
      q: `What is the GMP of ${ipo.name} IPO today?`,
      a:
        g.text === "N/A"
          ? `GMP for ${ipo.name} is not available right now. It is an unofficial grey market estimate and changes often.`
          : `The latest GMP of ${ipo.name} is ${g.text}. GMP is an unofficial grey market estimate, not a guarantee of listing gain.`,
    });
  }
  const over = overallOf(ipo);
  if (over > 0)
    out.push({
      q: `What is the subscription status of ${ipo.name} IPO?`,
      a: `${ipo.name} IPO is subscribed ${fmtNum(over)} times overall${ipo.retailSub > 0 ? `, with retail portion at ${fmtNum(ipo.retailSub)}x` : ""}.`,
    });
  out.push({
    q: `How to check ${ipo.name} IPO allotment status?`,
    a: `After the allotment date, check the status on the registrar${ipo.registrar && ipo.registrar !== "Registrar" ? ` (${ipo.registrar})` : ""} website or the exchange allotment page using your PAN or application number.`,
  });
  return out;
      }

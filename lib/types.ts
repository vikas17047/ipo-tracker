export type Status = "Live" | "Upcoming" | "Closed" | "Listed";
export type Category = "Mainboard" | "SME";
export type Investor = "Retail" | "sNII" | "bNII";

export interface BreakupRow {
  label: string; // QIB, bNII, sNII, NII, Retail, Employee, Total
  offered: number; // shares reserved/offered
  bid: number; // shares applied/bid
  times: number; // subscription (x)
}

export interface Ipo {
  id: string;
  slug: string; // SEO URL: /ipo/<slug>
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
  issueSizeCr: number; // 0 = abhi confirm nahi (UI me blank)
  issueSizeVerified?: boolean; // 2+ alag sources se cross-check ho chuka
  issueSizeSources?: string[];
  lotSizeVerified?: boolean;
  lotSizeSources?: string[];
  registrar: string;
  allotmentUrl: string;
  retailSub: number;
  sniiSub: number;
  bniiSub: number;
  niiSub?: number; // combined NII when NSE does not split sNII and bNII
  listedAt?: number; // listing price (Rs)
  overallSub?: number; // overall subscription (x)
  allotmentDate?: string;
  closeTs?: number; // issue close date (UTC midnight ms)
  openTs?: number; // issue open date (UTC midnight ms)
  listingTs?: number; // listing date (UTC midnight ms)
  retailAppsReserved?: number;
  retailAppsApplied?: number;
  retailSharesOffered?: number;
  retailSharesBid?: number;
  qibSub?: number;
  subscriptionKnown?: { qib: boolean; nii: boolean; retail: boolean; splitNii: boolean; snii: boolean; bnii: boolean };
  breakup?: BreakupRow[];
}

export interface NewsItem {
  id: string;
  source: string; // "SEBI" | "RBI" ...
  title: string;
  description: string; // feed ka short description (plain text)
  link: string; // original source link
  date: string | null; // ISO date
  summary: string | null; // ~50 word AI summary (null = abhi nahi bani)
}

export interface NewsFile {
  updatedAt: string | null;
  items: NewsItem[];
}

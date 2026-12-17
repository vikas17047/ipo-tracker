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
  listedAt?: number; // listing price (Rs)
  overallSub?: number; // overall subscription (x)
  allotmentDate?: string;
  closeTs?: number; // issue close date (UTC midnight ms)
  openTs?: number; // issue open date (UTC midnight ms)
  listingTs?: number; // listing date (UTC midnight ms)
  gmpKnown?: boolean; // true = GMP source se mila (0 bhi ho sakta hai)
  retailAppsReserved?: number;
  retailAppsApplied?: number;
  retailSharesOffered?: number;
  retailSharesBid?: number;
  qibSub?: number;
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

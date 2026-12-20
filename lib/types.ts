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
  /** Applications ka source: kitne alag sources ne same count diya (2+ = verified) */
  retailAppsSources?: string[];
  retailAppsVerified?: boolean;
  /** Retail subscription (x) kin sources se aaya, aur kya sources aapas me mel nahi khaate */
  retailSubSources?: string[];
  retailSubDisagree?: boolean;
  /** Retail live data last kab fetch hua (ISO) */
  retailLiveAt?: string;
  qibSub?: number;
  breakup?: BreakupRow[];
}

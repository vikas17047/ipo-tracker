export type Status = "Live" | "Upcoming" | "Closed" | "Listed";
export type Category = "Mainboard" | "SME";
export type Investor = "Retail" | "sNII" | "bNII";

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
  gmpKnown?: boolean; // true = GMP source se mila (0 bhi ho sakta hai)
  retailAppsReserved?: number;
  retailAppsApplied?: number;
  retailSharesOffered?: number;
  retailSharesBid?: number;
}

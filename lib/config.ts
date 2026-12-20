/**
 * Site ki chhoti settings. Yahin se behavior badal sakte ho.
 */

/** true = "Closed" status wale IPO (band ho gaye, abhi list nahi hue) site par nahi dikhte. false = /closed tab me dikhte hain, listing ke baad khud "Listed" me chale jaate hain */
export const HIDE_CLOSED = false;

/** Page khula ho to data itne ms me khud refresh hota hai */
export const AUTO_REFRESH_MS = 60_000;

/* ------------------------- Data cross-check ------------------------- */

/** Issue size tabhi dikhega jab itne ALAG sources same value dein (warna blank "—") */
export const ISSUE_SIZE_MIN_SOURCES = 2;
/** Lot size ke liye bhi same rule */
export const LOT_SIZE_MIN_SOURCES = 2;
/** Issue size me itna farak (3%) chalega: sources rounding alag karte hain */
export const ISSUE_SIZE_TOLERANCE = 0.03;
/** Bahari site ke page itne second cache hote hain (kam = jaldi naya data, par zyada requests) */
export const SOURCE_REVALIDATE_S = 1800;

/* ------------------------------- SEO -------------------------------- */

/** Apni asli domain yahan (ya Vercel env me NEXT_PUBLIC_SITE_URL) */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://ipo-tracker-theta.vercel.app").replace(/\/$/, "");
export const SITE_NAME = "IPO Tracker";

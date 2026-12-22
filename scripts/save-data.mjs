// Website se data lekar data/snapshot.json me save karta hai (GitHub Actions chalata hai)
import { readFileSync, writeFileSync } from "node:fs";

const site = (process.env.SITE_URL ?? "").replace(/\/$/, "");
if (!site) throw new Error("SITE_URL variable set nahi hai");

const res = await fetch(`${site}/api/ipos?t=${Date.now()}`, { signal: AbortSignal.timeout(60000) });
if (!res.ok) throw new Error(`Website ne HTTP ${res.status} diya`);
const { ipos = [] } = await res.json();
if (!ipos.length) throw new Error("Koi IPO nahi mila, purana data waisa hi rahega");

/** Listing price: NSE ki daily file se listing din ka open. PREV_CLOSE = issue price ho tabhi maante hain */
async function listingPrice(ipo) {
  const d = new Date(ipo.listingTs);
  const p = (n) => String(n).padStart(2, "0");
  const url = `https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_${p(d.getUTCDate())}${p(d.getUTCMonth() + 1)}${d.getUTCFullYear()}.csv`;
  try {
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) return console.log(ipo.name, "bhavcopy HTTP", r.status);
    const sym = ipo.id.replace(/-[^-]*$/, "");
    const row = (await r.text()).split("\n").map((l) => l.split(",").map((c) => c.trim())).find((c) => c[0] === sym);
    if (row && Math.abs(Number(row[3]) - ipo.priceHigh) < 0.01) return Number(row[4]) || undefined;
    console.log(ipo.name, "listing row nahi mili");
  } catch (e) {
    console.log(ipo.name, e.message);
  }
}

for (const i of ipos) {
  if (i.status === "Listed" && !i.listedAt && i.listingTs && i.listingTs <= Date.now() && !i.id.startsWith("ext-"))
    i.listedAt = await listingPrice(i);
  delete i.retailLiveAt; // sirf time badalne par commit na ho
}

const file = "data/snapshot.json";
const bySlug = new Map(JSON.parse(readFileSync(file, "utf8")).map((i) => [i.slug, i]));
for (const i of ipos) bySlug.set(i.slug, i); // site pehle hi saved data ke saath merge karti hai
const cutoff = Date.now() - 60 * 86400000;
const rows = [...bySlug.values()]
  .filter((i) => (i.closeTs ?? i.listingTs ?? Date.now()) > cutoff)
  .sort((a, b) => a.slug.localeCompare(b.slug));
writeFileSync(file, JSON.stringify(rows, null, 1) + "\n");
console.log("Saved", rows.length, "IPO, listing price wale:", rows.filter((i) => i.listedAt).length);

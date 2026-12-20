import test from "node:test";
import assert from "node:assert/strict";
import { consensus } from "../lib/consensus.ts";
import { parseCr, parseIssueSizeCr, keyMatches, nameKey } from "../lib/text.ts";
import { getMetrics, gmpView } from "../lib/format.ts";

const ipo = (overrides = {}) => ({
  id: "TEST-EQ",
  slug: "test-ipo",
  name: "Test Limited",
  category: "Mainboard",
  status: "Live",
  exchange: "NSE",
  openDate: "1 Jan",
  closeDate: "3 Jan",
  listingDate: "TBA",
  priceLow: 100,
  priceHigh: 110,
  lotSize: 10,
  issueSizeCr: 0,
  gmp: 0,
  registrar: "Registrar",
  allotmentUrl: "https://example.com",
  retailSub: 0,
  sniiSub: 0,
  bniiSub: 0,
  ...overrides,
});

test("consensus requires distinct sources, not merely multiple candidate values", () => {
  const result = consensus(
    [
      { src: "nse", value: 100 },
      { src: "nse", value: 101 },
    ],
    { minSources: 2, tolerance: 0.03 },
  );
  assert.equal(result.confirmed, false);
  assert.equal(result.value, 0);
});

test("consensus prefers the configured source within an agreeing cluster", () => {
  const result = consensus(
    [
      { src: "nse", value: 101 },
      { src: "other", value: 100 },
    ],
    { minSources: 2, tolerance: 0.03, preferSrc: "nse" },
  );
  assert.equal(result.confirmed, true);
  assert.equal(result.value, 101);
  assert.deepEqual(result.sources, ["nse", "other"]);
});

test("Indian issue-size units normalize to crore", () => {
  assert.equal(parseCr("₹ 1,850.5 Cr"), 1850.5);
  assert.equal(parseCr("45 lakh"), 0.45);
  assert.equal(parseCr("12 mn"), 1.2);
  assert.equal(parseIssueSizeCr("Issue Size: ₹ 45 Lakhs"), 0.45);
});

test("IPO name matching tolerates legal suffixes and longer source names", () => {
  const key = nameKey("Mehta Hitech Limited");
  assert.equal(key, "mehta hitech");
  assert.equal(keyMatches("mehta hitech industries", key), true);
  assert.equal(keyMatches("another company", key), false);
  assert.equal(keyMatches("tata motors", "tata"), false);
});

test("unknown GMP is distinct from a confirmed zero GMP", () => {
  assert.equal(gmpView(ipo()).text, "N/A");
  assert.match(gmpView(ipo({ gmpKnown: true })).text, /₹0/);
});

test("known GMP drives estimated listing price and per-lot profit", () => {
  const metrics = getMetrics(ipo({ gmp: 15, lotSize: 20 }));
  assert.equal(metrics.listingPrice, 125);
  assert.equal(metrics.profitPerLot, 300);
});

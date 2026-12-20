import test from "node:test";
import assert from "node:assert/strict";
import { consensus } from "../lib/consensus.ts";
import { parseCr, parseIssueSizeCr, keyMatches, nameKey } from "../lib/text.ts";
import { classifyFeedStatus } from "../lib/ipo-status.ts";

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

test("closed IPO stays Closed after bidding ends until listing is confirmed", () => {
  const today = Date.UTC(2026, 11, 20);
  assert.equal(
    classifyFeedStatus({ source: "past", feedStatus: "", open: null, close: today - 1, today }),
    "Closed",
  );
});

test("feed status and dates classify live and upcoming issues", () => {
  const today = Date.UTC(2026, 11, 20);
  assert.equal(
    classifyFeedStatus({ source: "current", feedStatus: "", open: today, close: today + 2, today }),
    "Live",
  );
  assert.equal(
    classifyFeedStatus({ source: "upcoming", feedStatus: "", open: today + 2, close: today + 4, today }),
    "Upcoming",
  );
  assert.equal(
    classifyFeedStatus({ source: "bse_active", feedStatus: "Active", open: null, close: null, today }),
    "Live",
  );
  assert.equal(
    classifyFeedStatus({ source: "current", feedStatus: "", open: null, close: null, today }),
    "Live",
  );
  assert.equal(
    classifyFeedStatus({ source: "current", feedStatus: "Closed", open: null, close: null, today }),
    "Closed",
  );
});

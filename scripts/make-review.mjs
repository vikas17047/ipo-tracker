/**
 * rhp-inbox/ me jo RHP (PDF) ya link (.txt) mile, usse IPO review banata hai.
 * Output: data/reviews/<slug>.json  (site is file ko khud dikha deti hai)
 *
 * Env: GEMINI_API_KEY (zaroori), GEMINI_MODEL (optional), REVIEW_LANG (optional)
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const INBOX = "rhp-inbox";
const OUT_DIR = "data/reviews";
const BASE = process.env.GEMINI_BASE || "https://generativelanguage.googleapis.com";
// Model ka naam yahan hardcode nahi rehta: Google purane models band karta rehta hai (2.0-flash June 2026 me band ho gaya).
// Ab har run me ListModels se dekhte hain ki API key ko kaun se models mil rahe hain, aur unme se best chalta hai.
// GEMINI_MODEL secret ho to wo SABSE PEHLE try hota hai, par band ho chuka ho to baaki auto-discover wale chalte hain.
const STATIC_FALLBACK = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
];
let MODELS = [...new Set([process.env.GEMINI_MODEL, ...STATIC_FALLBACK].filter(Boolean))];
const deadModels = new Set(); // jin models ne 404 diya wo is run me dobara try nahi honge
const noThinkCfg = new Set(); // jin models ne thinkingConfig reject kiya
const LANG =
  process.env.REVIEW_LANG ||
  "simple, clear English that a first-time retail investor can follow (short sentences, easy words; keep terms like IPO, RHP, SEBI, OFS, P/E as they are)";
const LIMITS = [220000, 120000, 70000]; // pehle itna text bhejte hain; Gemini slow ho to chhota
const GEMINI_TIMEOUT = Number(process.env.GEMINI_TIMEOUT_MS) || 200000;
const DOWNLOAD_TIMEOUT = Number(process.env.DOWNLOAD_TIMEOUT_MS) || 150000;
const t0 = Date.now();
const log = (m) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Gemini free tier: calls ke beech gap (rate limit se bachne ke liye) aur ek run me max kitne IPO
const GAP_MS = Number(process.env.GEMINI_GAP_MS) || 12000;
const MAX_PER_RUN = Number(process.env.MAX_PER_RUN) || 3;
let lastCallAt = 0;
let dailyHit = false;
async function gap() {
  const wait = lastCallAt + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastCallAt = Date.now();
}
/* ---------------------------- PDF / link -> text ---------------------------- */

function pdfToText(file) {
  return execFileSync("pdftotext", ["-layout", file, "-"], {
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 1024,
  });
}

function cleanText(t) {
  return t
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

function htmlToText(html) {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

async function downloadOnce(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), DOWNLOAD_TIMEOUT);
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/pdf,text/html,*/*" },
      redirect: "follow",
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

async function downloadToText(url) {
  let buf;
  let lastErr = "";
  for (let i = 1; i <= 2 && !buf; i++) {
    try {
      log(`RHP link se download (koshish ${i})`);
      buf = await downloadOnce(url);
    } catch (e) {
      lastErr = e?.name === "AbortError" ? "timeout (site bahut slow hai)" : e?.message || String(e);
      log(`  download fail: ${lastErr}`);
    }
  }
  if (!buf)
    throw new Error(
      `[Download] RHP link se file nahi aayi: ${lastErr}. Company/NSE/BSE ki site GitHub ko block ya slow kar rahi hai. RHP PDF phone me download karke .pdf upload karo.`,
    );
  log(`download ho gaya (${Math.round(buf.length / 1024)} KB)`);
  if (buf.subarray(0, 4).toString() === "%PDF") {
    const tmp = path.join("/tmp", `dl-${Date.now()}.pdf`);
    fs.writeFileSync(tmp, buf);
    return pdfToText(tmp);
  }
  if (/drive\.(usercontent\.)?google\.com/i.test(url))
    throw new Error(
      "[Drive] Google Drive se PDF nahi mili. Drive me file ko Share -> General access -> 'Anyone with the link' (Viewer) karo, ya PDF seedha upload karo.",
    );
  return htmlToText(buf.toString("utf8"));
}
/* ------------------------- bade RHP ko chhota karna ------------------------- */

// [heading pattern, kitne characters lene hain]
const WINDOWS = [
  [/summary of (the )?(offer|issue) document|summary of the offer/i, 30000],
  [/\bRISK FACTORS\b/, 60000],
  [/objects of the (offer|issue)/i, 25000],
  [/basis for (offer|issue) price/i, 25000],
  [/capital structure|our promoters? and promoter group/i, 25000],
  [/summary of (restated )?financial (information|statements)|restated (consolidated )?financial (information|statements)/i, 60000],
  [/management.s discussion and analysis/i, 50000],
  [/outstanding litigation|legal and other information/i, 25000],
  [/summary of (the )?restated (consolidated )?(statement of )?cash flows?/i, 15000],
  [/our operating and financial metrics|key performance indicators/i, 25000],
  [/share of (our )?top (ten|10) customers|top (ten|10) customers/i, 15000],
];

function findBodyStart(text, re) {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let best = -1;
  let m;
  while ((m = g.exec(text))) {
    const next = text.slice(m.index, m.index + 700);
    if (/\.{5,}/.test(next)) continue; // table of contents ki line
    best = m.index;
    break;
  }
  return best;
}

function condense(text, limit) {
  if (text.length <= limit) return text;
  const ranges = [[0, 15000]];
  for (const [re, size] of WINDOWS) {
    const s = findBodyStart(text, re);
    if (s >= 0) ranges.push([s, s + size]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  let out = merged.map(([a, b]) => text.slice(a, b)).join("\n\n[...]\n\n");
  if (out.length > limit) out = out.slice(0, limit);
  return out;
}
/* --------------------------------- Gemini --------------------------------- */

const FACTORS = {
  profitability: 1.5,
  debt: 1.5,
  valuation: 1.5,
  cashflow: 1.5,
  ofsAndPromoter: 1,
  litigation: 1,
  concentration: 1,
  useOfProceeds: 1,
};

const SYSTEM = `You are a careful Indian IPO analyst. You are given extracted text of an IPO's RHP (Red Herring Prospectus). Write a factual review for retail readers.

STRICT RULES:
- Use ONLY facts and numbers that appear in the given text. Never invent numbers. If something is not in the text, say it is not mentioned in the RHP.
- Mention the financial year/period whenever you quote a number.
- NO investment advice: never say buy, sell, subscribe, avoid, apply, target price, or guaranteed returns.
- Language: ${LANG}.
- "review": 4 to 6 paragraphs, about 500 words in total (between 430 and 580 words). Cover: what the company does; revenue and profit trend; debt and balance sheet (net worth, borrowings); positives; key risks; use of IPO proceeds and fresh issue vs OFS; valuation (P/E or similar if given in the text).
- "riskReasons": 4 to 6 short points (max 25 words each), each with a concrete fact or number from the RHP.
- "factors": give each risk factor an integer from 0 (very low risk) to 10 (very high risk), judged only from the text:
  profitability (losses, falling margins = high), debt (high debt/equity, rising borrowings = high), valuation (expensive vs peers/own earnings = high), cashflow (negative operating cash flow, stretched working capital = high), ofsAndPromoter (large OFS share, big promoter stake sale = high), litigation (material cases = high), concentration (few customers/suppliers/products = high), useOfProceeds (mostly debt repayment/general corporate purposes = high).
- "companyName": exact company name from the RHP.
Return JSON only.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    companyName: { type: "STRING" },
    review: { type: "ARRAY", items: { type: "STRING" } },
    riskReasons: { type: "ARRAY", items: { type: "STRING" } },
    factors: {
      type: "OBJECT",
      properties: Object.fromEntries(Object.keys(FACTORS).map((k) => [k, { type: "INTEGER" }])),
      required: Object.keys(FACTORS),
    },
  },
  required: ["companyName", "review", "riskReasons", "factors"],
};

let modelIdx = 0;

/** "gemini-3.8-flash" -> 3.8 (version), taaki naya model pehle aaye */
function modelRank(name) {
  const v = Number((name.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
  const lite = /lite/.test(name) ? 1 : 0;
  const preview = /preview|exp/.test(name) ? 1 : 0;
  const pro = /pro/.test(name) ? 1 : 0;
  // chhota score = pehle try. Stable flash > stable lite > preview flash > pro
  return pro * 1000 + preview * 100 + lite * 50 - v;
}

/** API key ke liye abhi kaun se text models available hain (ListModels) */
async function discoverModels(apiKey) {
  try {
    const r = await fetch(`${BASE}/v1beta/models?pageSize=200`, {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) {
      console.warn(`  ListModels HTTP ${r.status}: ${(await r.text().catch(() => "")).slice(0, 200)}`);
      return [];
    }
    const j = await r.json();
    return (j.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map((m) => String(m.name || "").replace(/^models\//, ""))
      .filter((n) => /^gemini-\d/.test(n) && /(flash|pro)/.test(n))
      .filter((n) => !/(image|tts|live|audio|embed|robotics|computer-use|omni|native|transcribe|veo|imagen|learnlm|thinking|translate|customtools|-latest$)/.test(n))
            .sort((a, b) => modelRank(a) - modelRank(b) || a.localeCompare(b));
  } catch (e) {
    console.warn(`  ListModels fail: ${e?.message || e}`);
    return [];
  }
}

async function initModels(apiKey) {
  const found = await discoverModels(apiKey);
  const pinned = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : [];
  MODELS = [...new Set([...pinned, ...found, ...STATIC_FALLBACK])];
  log(`Models (try order): ${MODELS.slice(0, 6).join(", ")}${MODELS.length > 6 ? " ..." : ""}${found.length ? "" : "  [ListModels se list nahi mili, static list use ho rahi hai]"}`);
}

function nextAlive(from) {
  for (let i = from; i < MODELS.length; i++) if (!deadModels.has(MODELS[i])) return i;
  return -1;
}

function thinkingCfg(model) {
  if (noThinkCfg.has(model)) return {};
  // Thinking tokens bhi maxOutputTokens me ginte hain: JSON beech me kat na jaye isliye thinking kam rakhte hain
  if (/gemini-3/.test(model)) return { thinkingConfig: { thinkingLevel: "low" } };
  if (/gemini-2\.5-(flash|flash-lite)$/.test(model)) return { thinkingConfig: { thinkingBudget: 0 } };
  return {};
}

async function callGemini(apiKey, text, system = SYSTEM, schema = SCHEMA, maxTokens = 8192) {
  let tokens = maxTokens;
  let loops = 0;
  const tried = [];
  while (loops++ < 14) {
    modelIdx = nextAlive(modelIdx);
    if (modelIdx < 0) {
      const err = new Error(
        `[Gemini] koi model chala nahi (try kiye: ${tried.join(", ") || "-"}). GEMINI_API_KEY check karo (aistudio.google.com se nayi key) aur GitHub Secret GEMINI_MODEL hata do ya naya model naam likho. Ye script ab khud naye models dhoondhti hai, to key ka access dekho.`,
      );
      err.code = "NOMODEL";
      throw err;
    }
    const model = MODELS[modelIdx];
    if (!tried.includes(model)) tried.push(model);
    await gap();
    let r;
    try {
      r = await fetch(`${BASE}/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: `RHP TEXT:\n\n${text}` }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: tokens,
            responseMimeType: "application/json",
            responseSchema: schema,
            ...thinkingCfg(model),
          },
        }),
        signal: AbortSignal.timeout(GEMINI_TIMEOUT),
      });
    } catch (e) {
      if (e?.name === "TimeoutError" || e?.name === "AbortError") {
        const err = new Error("Gemini ne time par jawab nahi diya");
        err.code = "TIMEOUT";
        throw err;
      }
      throw new Error(`[Gemini] network error: ${e?.message || e}`);
    }

    if (r.status === 429 || r.status >= 500) {
      const body = await r.text().catch(() => "");
      const daily = /PerDay|per day|daily/i.test(body);
      console.warn(`  Gemini ${model} HTTP ${r.status}${daily ? " (daily limit)" : ""}`);
      // Har model ka limit alag hota hai: agla model try karo
      if (nextAlive(modelIdx + 1) >= 0) {
        modelIdx = nextAlive(modelIdx + 1);
        await sleep(5000);
        continue;
      }
      if (daily) {
        const err = new Error("[Gemini] aaj ka free limit khatam ho gaya. Kal dobara 'Run workflow' dabao (ya auto-retry ka intezaar karo).");
        err.code = "DAILY";
        throw err;
      }
      const m = body.match(/"retryDelay":\s*"(\d+)/);
      const wait = Math.min(90, (m ? Number(m[1]) : 40) + 5) * 1000;
      console.warn(`  ${Math.round(wait / 1000)} sec ruk ke pehle model se dobara...`);
      modelIdx = 0;
      await sleep(wait);
      continue;
    }

    if (!r.ok) {
      const b = await r.text().catch(() => "");
      console.warn(`  Gemini ${model} HTTP ${r.status}: ${b.slice(0, 300)}`);
      // thinkingConfig is model par support nahi: bina uske dobara
      if (r.status === 400 && /think/i.test(b) && !noThinkCfg.has(model)) {
        noThinkCfg.add(model);
        continue;
      }
      // 404 = model band/naam galat; 403/400 = is model par access nahi: ise chhod ke agla
      if ([400, 403, 404].includes(r.status)) {
        deadModels.add(model);
        if (r.status === 403 && nextAlive(0) < 0) {
          throw new Error("[Gemini] API key ko access nahi mila (HTTP 403). GEMINI_API_KEY check karo.");
        }
        continue;
      }
      throw new Error(`[Gemini] API error (HTTP ${r.status}, model ${model}). GEMINI_API_KEY check karo.`);
    }

    const j = await r.json();
    const cand = j?.candidates?.[0];
    const out = (cand?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
    try {
      return JSON.parse(out.replace(/^\s*```json|```\s*$/g, "").trim());
    } catch {
      // Jawab beech me kat gaya (MAX_TOKENS) ya JSON kharab: zyada tokens ke saath dobara
      console.warn(`  Gemini ${model} ka JSON adhoora (finishReason=${cand?.finishReason || "?"}), tokens badha ke dobara`);
            if (tokens < 32768) tokens = Math.min(32768, tokens * 2);
      else if (nextAlive(modelIdx + 1) >= 0) modelIdx = nextAlive(modelIdx + 1);
      else throw new Error("[Gemini] jawab ka JSON baar-baar kharab aaya. Dobara 'Run workflow' dabao.");
    }
  }
  throw new Error("[Gemini] abhi busy hai (limit). Thodi der baad Actions me 'Run workflow' dabao.");
}
/* ------------------------- Financial charts ka data ------------------------- */

const NUM = { type: "NUMBER", nullable: true };
const NUMS = { type: "ARRAY", items: NUM };

const FIN_SYSTEM = `You extract structured numbers from an Indian IPO RHP (Red Herring Prospectus) text. Use ONLY numbers that appear in the text (restated financial statements, key financial metrics tables). NEVER invent, estimate or compute numbers that are not printed; use null when a value is not available.

RULES:
- "periods": oldest to newest, one entry per column, max 4 entries (last 3 full financial years plus the latest part-year period if the RHP has one). Label format: "FY24", "FY25", "FY26" and for a part-year "6M FY27" or "9M FY26". Set stub=true ONLY for a part-year period (6 or 9 months), false for full 12-month years. Use the same period order in EVERY array.
- All amounts in Indian Rupees CRORE with up to 2 decimals. Convert: 1 crore = 10 million = 100 lakh = 10,000 thousand. Example: Rs 8,795.85 million = 879.59 crore. Never mix units.
- "revenue" = Revenue from operations (for banks/NBFCs: total income). "pat" = restated profit after tax for the year/period (negative if loss). "ebitda" = EBITDA as printed in the RHP (null if not printed). "cfo" = Net cash from/(used in) operating activities (negative if used). "debt" = Total borrowings (non-current + current borrowings, including lease liabilities only if the RHP counts them in its total borrowings figure). "netWorth" = Net worth as printed in the RHP.
- "kind": "bank_nbfc" if the issuer is a bank, NBFC, microfinance or housing finance company; otherwise "standard". For bank_nbfc also fill "nii" (Net interest income, Rs crore), "nim" (Net interest margin %, as printed), "gnpa" and "nnpa" (% , as printed); ebitda and debt may be null.
- "mix": revenue split by product/service segment (preferred), or if not available by geography (domestic vs export / state). "shares" = % of revenue from operations for each period, same order as periods, as printed. Keep at most 6 items; group the rest into "Others". Each period's shares should add to about 100. Omit "mix" if the RHP gives no split.
- "customers": share of revenue from Top 5 and Top 10 customers (%), per period, as printed (null if missing).
Return JSON only.`;

const FIN_SCHEMA = {
  type: "OBJECT",
  properties: {
    kind: { type: "STRING" },
    periods: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { label: { type: "STRING" }, stub: { type: "BOOLEAN" } },
        required: ["label", "stub"],
      },
    },
    revenue: NUMS,
    pat: NUMS,
    ebitda: NUMS,
    cfo: NUMS,
    debt: NUMS,
    netWorth: NUMS,
    nii: NUMS,
    nim: NUMS,
    gnpa: NUMS,
    nnpa: NUMS,
    mix: {
      type: "OBJECT",
      properties: {
        basis: { type: "STRING" },
        items: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: { label: { type: "STRING" }, shares: NUMS },
            required: ["label", "shares"],
          },
        },
      },
    },
    customers: {
      type: "OBJECT",
      properties: { top5: NUMS, top10: NUMS },
    },
  },
  required: ["kind", "periods", "revenue", "pat"],
};

const SERIES_KEYS = ["revenue", "pat", "ebitda", "cfo", "debt", "netWorth", "nii", "nim", "gnpa", "nnpa"];

/** Galat/adhoora data ho to chart nahi banta (review fir bhi ban jata hai). Return: { data } ya { problem } */
function checkFinancials(d) {
  if (!d || !Array.isArray(d.periods)) return { problem: "periods nahi mile" };
  const n = d.periods.length;
  if (n < 2 || n > 6) return { problem: `periods ki ginti galat (${n})` };
  if (d.periods.some((p) => !p || typeof p.label !== "string" || !p.label.trim()))
    return { problem: "period label khali" };
  const out = {
    kind: d.kind === "bank_nbfc" ? "bank_nbfc" : "standard",
    periods: d.periods.map((p) => ({ label: p.label.trim(), stub: p.stub === true })),
  };
  for (const k of SERIES_KEYS) {
    const v = d[k];
    if (!Array.isArray(v)) continue;
    if (v.length !== n) {
      if (k === "revenue" || k === "pat") return { problem: `${k} ki length periods se alag hai` };
      continue; // optional series galat length ki ho to chhod do
    }
    const arr = v.map((x) => (typeof x === "number" && Number.isFinite(x) ? Math.round(x * 100) / 100 : null));
    if (arr.some((x) => x !== null)) out[k] = arr;
  }
  if (!out.revenue || !out.pat) return { problem: "revenue ya PAT nahi mila" };
  // unit mismatch pakadne ke liye: PAT revenue se bahut bada nahi ho sakta
  for (let i = 0; i < n; i++) {
    const r = out.revenue[i];
    const p = out.pat[i];
    if (r !== null && p !== null && r > 0 && Math.abs(p) > r * 5) return { problem: "PAT aur revenue ke units mel nahi khaate" };
  }
  if (d.mix && Array.isArray(d.mix.items)) {
    const items = d.mix.items
      .filter((it) => it && typeof it.label === "string" && Array.isArray(it.shares) && it.shares.length === n)
      .map((it) => ({
        label: it.label.trim(),
        shares: it.shares.map((x) => (typeof x === "number" && Number.isFinite(x) ? Math.round(x * 100) / 100 : null)),
      }));
    // har period ka total ~100 hona chahiye, warna mix chhod do
    const okTotals = items.length >= 2 && Array.from({ length: n }, (_, i) => items.reduce((s, it) => s + (it.shares[i] ?? 0), 0)).every((t) => t === 0 || (t > 90 && t < 110));
    if (okTotals) out.mix = { basis: typeof d.mix.basis === "string" && d.mix.basis.trim() ? d.mix.basis.trim() : "Segment", items };
  }
  if (d.customers && typeof d.customers === "object") {
    const c = {};
    for (const k of ["top5", "top10"]) {
      const v = d.customers[k];
      if (Array.isArray(v) && v.length === n) {
        const arr = v.map((x) => (typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 100 ? x : null));
        if (arr.some((x) => x !== null)) c[k] = arr;
      }
    }
    if (c.top5 || c.top10) out.customers = c;
  }
  return { data: out };
  }

/** Review se alag, non-fatal: fail ho to null (review bina chart ke chalta hai) */
let finProblem = "";
async function analyseFinancials(apiKey, fullText) {
  finProblem = "";
  let hint = "";
  for (const limit of LIMITS) {
    const text = condense(fullText, limit);
    log(`Financials ke liye Gemini ko ${Math.round(text.length / 1000)}k characters bheje`);
    try {
      const d = await callGemini(apiKey, text + hint, FIN_SYSTEM, FIN_SCHEMA, 4096);
      const r = checkFinancials(d);
      if (r.data) return r.data;
      console.warn(`  Financials check: ${r.problem}`);
      finProblem = r.problem;
      hint = `\n\n(Pichhli baar ye galti thi: ${r.problem}. Sudhaar karo: har array ki length periods ke barabar rakho, amounts Rs crore me.)`;
    } catch (e) {
      if (e.code === "TIMEOUT") {
        log("  Gemini slow tha -> chhota text try karte hain");
        finProblem = "Gemini slow tha (timeout)";
        continue;
      }
      console.warn(`  Financials fail: ${e.message}`);
      finProblem = e.message;
      return null;
    }
  }
  return null;
}
const ADVICE =
  /target price|guaranteed|multibagger|kharid(o|ein)|bech(o|ein)|\b(you should|must|should)\s+(buy|sell|apply|subscribe|avoid)\b|(apply|subscribe|avoid)\s+(karein|karo|kijiye)|\b(buy|sell)\s+(rating|recommendation)\b/i;

function words(arr) {
  return arr.join(" ").split(/\s+/).filter(Boolean).length;
}

function validate(d) {
  if (!d || !Array.isArray(d.review) || !Array.isArray(d.riskReasons) || !d.factors)
    return "format galat";
  const review = d.review.filter((x) => typeof x === "string" && x.trim());
  if (review.length < 3) return "review bahut chhota";
  const w = words(review);
  if (w < 300 || w > 800) return `review ${w} words ka hai (300-800 chahiye)`;
  if (d.riskReasons.filter((x) => typeof x === "string" && x.trim()).length < 3)
    return "risk reasons kam hain";
  if (ADVICE.test(review.join(" ") + " " + d.riskReasons.join(" "))) return "investment advice jaisa text aa gaya";
  return null;
}

function riskScore(factors) {
  let sum = 0;
  let wsum = 0;
  for (const [k, w] of Object.entries(FACTORS)) {
    const v = Math.min(10, Math.max(0, Math.round(Number(factors[k]))));
    sum += (Number.isFinite(v) ? v : 5) * w;
    wsum += w;
  }
  return Math.round((sum / (wsum * 10)) * 100);
}

async function analyse(apiKey, fullText) {
  let lastProblem = "";
  for (const limit of LIMITS) {
    const text = condense(fullText, limit);
    for (let i = 0; i < 2; i++) {
      log(`Gemini ko ${Math.round(text.length / 1000)}k characters bheje`);
      let d;
      try {
        d = await callGemini(apiKey, text + (lastProblem ? `\n\n(Pichhli baar ye galti thi: ${lastProblem}. Sudhaar karo.)` : ""));
      } catch (e) {
        if (e.code === "TIMEOUT") {
          log("  Gemini slow tha -> chhota text try karte hain");
          lastProblem = "";
          break; // agle (chhote) limit par
        }
        throw e;
      }
      const problem = validate(d);
      if (!problem) return d;
      console.warn(`  Validation: ${problem}`);
      lastProblem = problem;
    }
    if (lastProblem) break; // validation baar-baar fail: ab aur nahi
  }
  if (lastProblem)
    throw new Error(`[Gemini] review check me pass nahi hua (${lastProblem}). Dobara 'Run workflow' dabao.`);
  throw new Error("[Gemini] teeno koshish me time par jawab nahi diya. Thodi der baad 'Run workflow' dabao.");
}
/* ---------------------------------- MAIN ---------------------------------- */

// Google Drive ka share link ("/file/d/ID/view") asli PDF download link me badalta hai
function driveDirect(url) {
  const m =
    url.match(/drive\.google\.com\/file\/d\/([\w-]+)/i) ||
    url.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]+)/i);
  if (!m) return url;
  return `https://drive.usercontent.google.com/download?id=${m[1]}&export=download&confirm=t`;
}

function slugFromFile(name) {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/&/g, " and ")
    .replace(/\b(limited|ltd|pvt|private|public)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function writeError(slug, msg) {
  fs.writeFileSync(path.join(INBOX, `ERROR-${slug}.txt`), `${msg}\n`);
  console.error(`X ${slug}: ${msg}`);
}

async function processOne(apiKey, file) {
  modelIdx = 0;
  const ext = path.extname(file).toLowerCase();
  // File ka naam khud theek kar dete hain: chhote letters, "-", aur limited/ltd hata ke (site ke slug jaisa)
  const slug = slugFromFile(path.basename(file, ext));
    if (!slug) {
    const rawName = path.basename(file, ext).replace(/[^a-zA-Z0-9-]+/g, "-") || "unknown";
    writeError(
      rawName,
        `File ka naam samajh nahi aaya: "${path.basename(file)}". Naam IPO page ke link ke last hisse jaisa rakho (jaise sillverton-industries.txt).`,
    );
    return false;
  }
  console.log(`-> ${slug}`);
  try {
    let text;
    let rhpUrl;
    if (ext === ".pdf") {
      text = pdfToText(path.join(INBOX, file));
      rhpUrl = ""; // PDF site par save nahi karte (storage bachane ke liye)
    } else {
      const url = fs.readFileSync(path.join(INBOX, file), "utf8").split(/\s+/).find((x) => /^https?:\/\//i.test(x));
      if (!url) throw new Error("txt file me https:// wala link nahi mila.");
      text = await downloadToText(driveDirect(url));
      rhpUrl = url.replace(/^http:\/\//i, "https://");
    }
    text = cleanText(text);
    if (text.length < 20000)
      throw new Error(
        "RHP se kaafi text nahi nikla (scan PDF ho sakti hai ya link ne block kiya). Asli RHP PDF download karke upload karo.",
      );
    log(`RHP text ready: ${Math.round(text.length / 1000)}k characters`);
    const outFile = path.join(OUT_DIR, `${slug}.json`);

    // Purana review hai par charts ka data nahi: review text waisa hi rakho, sirf financials jodo
    if (fs.existsSync(outFile) && !process.env.FORCE_FULL) {
      const old = JSON.parse(fs.readFileSync(outFile, "utf8"));
      if (!old.financials) {
        const fin = await analyseFinancials(apiKey, text);
        if (!fin)
          throw new Error(
            `[Financials] Chart ka data nahi bana. Wajah: ${finProblem || "pata nahi"}. Auto-retry hoga, ya 'Run workflow' dabao; na chale to scan-free RHP PDF upload karo.`,
          );
        old.financials = fin;
        fs.writeFileSync(outFile, JSON.stringify(old, null, 2) + "\n");
        fs.unlinkSync(path.join(INBOX, file));
        fs.rmSync(path.join(INBOX, `ERROR-${slug}.txt`), { force: true });
        console.log(`OK ${slug}: financial charts add ho gaye (review text same raha)`);
        return true;
      }
    }

    const data = await analyse(apiKey, text);
    const financials = await analyseFinancials(apiKey, text);
    if (!financials) console.warn("  ! Financial charts ka data nahi bana; review bina charts ke save hoga.");
    const out = {
      rhpUrl,
      reviewDate: new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      }),
      riskScore: riskScore(data.factors),
      riskReasons: data.riskReasons.map((s) => s.trim()).filter(Boolean),
      review: data.review.map((s) => s.trim()).filter(Boolean),
      factorScores: data.factors,
      ...(financials ? { financials } : {}),
    };
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(path.join(OUT_DIR, `${slug}.json`), JSON.stringify(out, null, 2) + "\n");
    fs.unlinkSync(path.join(INBOX, file)); // review ban gaya, inbox ki file hata do
    fs.rmSync(path.join(INBOX, `ERROR-${slug}.txt`), { force: true });
    console.log(`OK ${slug}: risk ${out.riskScore}/100, ${words(out.review)} words`);
    return true;
  } catch (e) {
    if (e?.code === "DAILY") dailyHit = true;
    writeError(slug, e.message || String(e));
    return false;
  }
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  const files = fs
    .readdirSync(INBOX)
    .filter((f) => /\.(pdf|txt)$/i.test(f) && !/^ERROR-/i.test(f) && !/^README/i.test(f));
  // Jis IPO ki file inbox me nahi bachi, uski purani ERROR file hata do
  const pending = new Set(files.map((f) => slugFromFile(path.basename(f, path.extname(f)))));
  for (const f of fs.readdirSync(INBOX)) {
    const m = f.match(/^ERROR-(.+)\.txt$/i);
    if (m && !pending.has(m[1])) fs.rmSync(path.join(INBOX, f), { force: true });
  }
  if (files.length === 0) return console.log("rhp-inbox me koi PDF/txt nahi mila.");
  if (!apiKey) {
    for (const f of files)
      writeError(path.basename(f, path.extname(f)), "GEMINI_API_KEY set nahi hai (GitHub Settings -> Secrets).");
    process.exit(0);
  }
  await initModels(apiKey);
  // Ek run me MAX_PER_RUN IPO; baaki agle (auto) run me
  for (const f of files.slice(0, MAX_PER_RUN)) {
    try {
      await processOne(apiKey, f);
    } catch (e) {
      console.error(`X ${f}: ${e.message}`);
    }
    if (dailyHit) break; // aaj ka limit khatam: baaki files ko mat chhedo
  }
  if (files.length > MAX_PER_RUN) console.log(`${files.length - MAX_PER_RUN} IPO agle run me honge.`);
}

main();

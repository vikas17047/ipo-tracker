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
const MODELS = process.env.GEMINI_MODEL
  ? [process.env.GEMINI_MODEL]
  : ["gemini-2.5-flash", "gemini-3.5-flash", "gemini-2.5-flash-lite"];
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
async function callGemini(apiKey, text) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const model = MODELS[modelIdx];
    let r;
    try {
      r = await fetch(`${BASE}/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: "user", parts: [{ text: `RHP TEXT:\n\n${text}` }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 8192,
            responseMimeType: "application/json",
            responseSchema: SCHEMA,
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
      console.warn(`  Gemini ${model} HTTP ${r.status}, 40 sec ruk ke dobara...`);
      await sleep(40000);
      continue;
    }
    if ([400, 403, 404].includes(r.status) && modelIdx < MODELS.length - 1) {
      console.warn(`  Gemini ${model} HTTP ${r.status} -> agla model try kar rahe hain`);
      modelIdx++;
      continue;
    }
    if (!r.ok) throw new Error(`[Gemini] API error (HTTP ${r.status}). GEMINI_API_KEY check karo.`);
    const j = await r.json();
    const out = (j?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    return JSON.parse(out.replace(/^```json|```$/g, "").trim());
  }
  throw new Error("[Gemini] abhi busy hai (limit). Thodi der baad Actions me 'Run workflow' dabao.");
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
    const data = await analyse(apiKey, text);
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
    };
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(path.join(OUT_DIR, `${slug}.json`), JSON.stringify(out, null, 2) + "\n");
    fs.unlinkSync(path.join(INBOX, file)); // review ban gaya, inbox ki file hata do
    fs.rmSync(path.join(INBOX, `ERROR-${slug}.txt`), { force: true });
    console.log(`OK ${slug}: risk ${out.riskScore}/100, ${words(out.review)} words`);
    return true;
  } catch (e) {
    writeError(slug, e.message || String(e));
    return false;
  }
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  const files = fs
    .readdirSync(INBOX)
    .filter((f) => /\.(pdf|txt)$/i.test(f) && !/^ERROR-/i.test(f) && !/^README/i.test(f));
  if (files.length === 0) return console.log("rhp-inbox me koi PDF/txt nahi mila.");
  if (!apiKey) {
    for (const f of files)
      writeError(path.basename(f, path.extname(f)), "GEMINI_API_KEY set nahi hai (GitHub Settings -> Secrets).");
    process.exit(0);
  }
  for (const f of files) await processOne(apiKey, f);
}

main();

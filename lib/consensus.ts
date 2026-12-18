/**
 * Cross-check engine.
 *
 * Alag-alag sources se ek hi cheez (jaise issue size) ke kai "candidate" values
 * aate hain. Value tabhi "confirmed" maani jaati hai jab kam se kam `minSources`
 * ALAG sources ek hi value par (tolerance ke andar) sehmat hon.
 * Confirm na ho to value 0 -> UI me "—" (blank) dikhta hai.
 */

export interface Candidate {
  src: string; // "nse" | "ipowatch" | "chittorgarh" | ...
  value: number;
}

export interface ConsensusResult {
  value: number; // 0 = confirm nahi hua
  sources: string[]; // jin sources ne agree kiya
  confirmed: boolean;
}

export function consensus(
  cands: Candidate[],
  opts: { minSources: number; tolerance: number; preferSrc?: string },
): ConsensusResult {
  const valid = cands.filter((c) => Number.isFinite(c.value) && c.value > 0);
  let best: { members: Candidate[]; srcs: Set<string> } | null = null;

  for (const anchor of valid) {
    const members = valid.filter(
      (c) => Math.abs(c.value - anchor.value) <= Math.max(anchor.value * opts.tolerance, 1e-9),
    );
    const srcs = new Set(members.map((m) => m.src));
    if (!best || srcs.size > best.srcs.size) best = { members, srcs };
  }

  if (!best || best.srcs.size < opts.minSources) {
    return { value: 0, sources: best ? [...best.srcs] : [], confirmed: false };
  }

  // Agree hue values me se preferred source (NSE) ki value, warna median
  const pref = best.members.find((m) => m.src === opts.preferSrc);
  let value: number;
  if (pref) value = pref.value;
  else {
    const vals = best.members.map((m) => m.value).sort((a, b) => a - b);
    value = vals[Math.floor(vals.length / 2)];
  }
  return { value, sources: [...best.srcs].sort(), confirmed: true };
}

/**
 * NSE ka "issueSize" kabhi shares ki ginti hota hai, kabhi rupees, kabhi crore.
 * Hum teeno tareeke se crore nikalte hain; baaki sources jo value se match karein
 * wahi sahi interpretation maani jaati hai (galat wale kisi se match nahi karte).
 */
export function nseIssueCandidates(rawValues: number[], priceHigh: number): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<number>();
  const add = (v: number) => {
    const r = Math.round(v * 100) / 100;
    if (r > 0 && !seen.has(r)) {
      seen.add(r);
      out.push({ src: "nse", value: r });
    }
  };
  for (const raw of rawValues) {
    if (!(raw > 0)) continue;
    if (priceHigh > 0) add((raw * priceHigh) / 1e7); // raw = shares
    if (raw >= 1e5) add(raw / 1e7); // raw = rupees
    if (raw < 1e5) add(raw); // raw = already crore
  }
  return out;
}

/** "Sillverton Industries Limited" + "SILLVERTON" -> "sillverton-industries" (SEO-friendly URL) */
export function slugify(name: string, symbol?: string): string {
  const base = name
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/&/g, " and ")
    .replace(/\b(limited|ltd|pvt|private|public)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (base) return base;
  return (symbol ?? "ipo").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "ipo";
}

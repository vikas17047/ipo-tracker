"use client";

import { useEffect, useState } from "react";
import type { NewsFile, NewsItem } from "@/lib/types";
import { IconExternal } from "@/components/ipo-ui";

const SOURCE_STYLE: Record<string, string> = {
  SEBI: "bg-emerald-100 text-emerald-700",
  RBI: "bg-sky-100 text-sky-700",
};

function fmtNewsDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Summary na bani ho to original description ke ~50 words dikhate hain */
function shortText(n: NewsItem): { text: string; ai: boolean } {
  if (n.summary) return { text: n.summary, ai: true };
  const words = (n.description || "").split(/\s+/).filter(Boolean);
  const text = words.length > 50 ? words.slice(0, 50).join(" ") + "…" : words.join(" ");
  return { text, ai: false };
}

function Newspaper({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
      <path d="M18 14h-8" />
      <path d="M15 18h-5" />
      <path d="M10 6h8v4h-8V6Z" />
    </svg>
  );
}

export function NewsFooter() {
  const [data, setData] = useState<NewsFile | null>(null);
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const [scrollLift, setScrollLift] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch("/api/news");
        const j = (await r.json()) as NewsFile;
        if (alive) setData(j);
      } catch {
        /* news optional hai, chup-chaap skip */
      }
    };
    load();
    const id = setInterval(load, 10 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const scrollRoot = document.getElementById("app-scroll");
    if (!scrollRoot) return;
    const onScroll = () => setScrollLift(Math.min(18, Math.max(0, scrollRoot.scrollTop * 0.025)));
    onScroll();
    scrollRoot.addEventListener("scroll", onScroll, { passive: true });
    return () => scrollRoot.removeEventListener("scroll", onScroll);
  }, []);

  const items = data?.items ?? [];

  // band footer me latest headlines ek ek karke badalti rehti hain
  useEffect(() => {
    if (open || items.length < 2) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % Math.min(items.length, 5)), 6000);
    return () => clearInterval(id);
  }, [open, items.length]);

  const current = items.length ? items[idx % Math.min(items.length, 5)] : null;

  return (
    <footer
      className="fixed left-3 right-3 bottom-3 z-30 rounded-2xl bg-white border border-slate-200 shadow-[0_-2px_12px_rgba(0,0,0,0.12)] pb-[env(safe-area-inset-bottom)] transition-transform duration-200"
      style={{ transform: `translateY(-${scrollLift}px)` }}
    >
      <div className="mx-auto max-w-3xl">
        {open && (
          <div className="max-h-[50dvh] overflow-y-auto px-4 pt-3 divide-y divide-slate-100">
            {items.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                Abhi koi news nahi hai. News har 6 ghante me update hoti hai.
              </p>
            ) : (
              items.map((n) => {
                const t = shortText(n);
                return (
                  <article key={n.id} className="py-3">
                    <div className="flex items-center gap-2 text-[10px]">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          SOURCE_STYLE[n.source] ?? "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {n.source}
                      </span>
                      <span className="text-slate-400">{fmtNewsDate(n.date)}</span>
                      {t.ai && <span className="text-slate-400">· AI summary</span>}
                    </div>
                    <h3 className="text-[13px] font-semibold text-slate-900 leading-snug mt-1">
                      {n.title}
                    </h3>
                    {t.text && (
                      <p className="text-[12px] text-slate-600 leading-relaxed mt-1">{t.text}</p>
                    )}
                    <a
                      href={n.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 mt-1.5"
                    >
                      Original source <IconExternal className="w-3 h-3" />
                    </a>
                  </article>
                );
              })
            )}
            <p className="text-[10px] text-slate-400 py-3">
              Summary AI se banti hai, ye investment advice nahi hai. Poori jaankari ke liye original link dekhein.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-left border-t border-slate-100 first:border-t-0"
        >
          <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-emerald-600 text-white text-[11px] font-semibold px-2.5 py-1">
            <Newspaper className="w-3.5 h-3.5" /> News
          </span>
          <span className="min-w-0 flex-1 truncate text-[12px] text-slate-600">
            {current ? current.title : "SEBI / RBI ki latest news yahan aayegi"}
          </span>
          <span className={`shrink-0 text-slate-400 text-xs transition-transform ${open ? "rotate-180" : ""}`}>
            ▲
          </span>
        </button>
      </div>
    </footer>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconRefresh, IconTrend } from "@/components/ipo-ui";
import { useIpos } from "@/components/ipo-provider";

const TABS = [
  { href: "/", label: "Mainboard" },
  { href: "/sme", label: "SME" },
  { href: "/closed", label: "Closed" },
  { href: "/listed", label: "Listed" },
] as const;

export function Header() {
  const pathname = usePathname();
  const { ipos, refreshing, refresh, usingSample, updatedAt } = useIpos();

  const counts: Record<string, number> = {
    "/": ipos.filter(
      (i) => i.category === "Mainboard" && (i.status === "Live" || i.status === "Upcoming"),
    ).length,
    "/sme": ipos.filter(
      (i) => i.category === "SME" && (i.status === "Live" || i.status === "Upcoming"),
    ).length,
    "/closed": ipos.filter((i) => i.status === "Closed").length,
    "/listed": ipos.filter((i) => i.status === "Listed").length,
  };

  return (
    <header className="shrink-0 z-30 bg-gradient-to-br from-emerald-600 to-teal-700 text-white px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 shadow-md">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <IconTrend className="w-5 h-5" />
              <Link href="/" className="text-lg font-extrabold leading-none">
                IPO Tracker
              </Link>
            </div>
            <p className="text-[11px] text-emerald-50/80 mt-1 truncate">
              {usingSample
                ? "Sample data (NSE se data nahi aaya)"
                : `Live NSE data${updatedAt ? ` · ${new Date(updatedAt).toLocaleTimeString("en-IN")}` : ""}`}
            </p>
          </div>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="shrink-0 p-2 rounded-full bg-white/15 disabled:opacity-60"
            aria-label="Refresh"
          >
            <IconRefresh className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>

        <nav className="grid grid-cols-4 gap-1.5 mt-3 p-1 rounded-xl bg-black/15" aria-label="Sections">
          {TABS.map((t) => {
            const active = pathname === t.href;
            return (
              <Link
                key={t.href}
                href={t.href}
                onClick={() => document.getElementById("app-scroll")?.scrollTo(0, 0)}
                aria-current={active ? "page" : undefined}
                className={`rounded-lg py-1.5 text-center text-xs font-semibold ${
                  active ? "bg-white text-emerald-700 shadow-sm" : "text-white/90"
                }`}
              >
                {t.label}
                <span className={`ml-1 text-[10px] ${active ? "text-emerald-600" : "text-white/70"}`}>
                  {counts[t.href]}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

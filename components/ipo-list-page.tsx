"use client";

import { useMemo, useState } from "react";
import type { Category, Status } from "@/lib/types";
import {
  IconSearch,
  IpoCard,
  TopRetailSection,
  fmtPct,
  getMetrics,
} from "@/components/ipo-ui";
import { useIpos } from "@/components/ipo-provider";

interface Props {
  /** None = dono category (Listed page) */
  category?: Category;
  /** Is page par kaun se status dikhenge */
  statuses: Status[];
  /** Listed page par Mainboard/SME chips */
  showCategoryFilter?: boolean;
  /** Khali hone par dikhne wala message */
  emptyText: string;
  /** Page ka H1 aur chhota intro (SEO) */
  heading: string;
  intro: string;
}

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 px-3 py-2.5 shadow-sm">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className="text-lg font-bold text-slate-900 leading-tight mt-0.5">{value}</p>
      {sub && <p className="text-[11px] text-slate-500 truncate mt-0.5">{sub}</p>}
    </div>
  );
}

export function IpoListPage({
  category,
  statuses,
  showCategoryFilter,
  emptyText,
  heading,
  intro,
}: Props) {
  const { ipos, loading, warnings } = useIpos();
  const isClosedPage = statuses.length === 1 && statuses[0] === "Closed";
  const [status, setStatus] = useState<"All" | Status>("All");
  const [cat, setCat] = useState<"All" | Category>("All");
  const [query, setQuery] = useState("");

  // Is page ke IPO (status/category ke hisaab se)
  const base = useMemo(
    () =>
      ipos.filter(
        (i) => statuses.includes(i.status) && (!category || i.category === category),
      ),
    [ipos, statuses, category],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = base.filter(
      (i) =>
        (status === "All" || i.status === status) &&
        (cat === "All" || i.category === cat) &&
        (!q || i.name.toLowerCase().includes(q)),
    );
    // Closed page: abhi abhi band hua IPO sabse upar
    if (isClosedPage)
      return [...rows].sort((a, b) => (b.closeTs ?? 0) - (a.closeTs ?? 0));
    // Listed page par Mainboard hamesha pehle (baaki order API se aata hai)
    if (!category) {
      const rank = (c: Category) => (c === "Mainboard" ? 0 : 1);
      return [...rows].sort((a, b) => rank(a.category) - rank(b.category));
    }
    return rows;
  }, [base, status, cat, query, category, isClosedPage]);

  const isListing = statuses.length === 1 && statuses[0] === "Listed";
  const showStats = !isListing && !isClosedPage;
  const liveCount = base.filter((i) => i.status === "Live").length;
  const upcomingCount = base.filter((i) => i.status === "Upcoming").length;
  const gmps = base.filter(
    (i) => (i.status === "Live" || i.status === "Upcoming") && i.gmp !== 0,
  );
  const bestGmp = gmps.length
    ? gmps.reduce((a, b) => (getMetrics(b).gainPct > getMetrics(a).gainPct ? b : a))
    : null;
  const topRetail = base
    .filter((i) => i.status === "Live" && i.retailSub > 0)
    .sort((x, y) => y.retailSub - x.retailSub)
    .slice(0, 5);

  const statusChips: Array<"All" | Status> = ["All", ...statuses];
  const catChips: Array<"All" | Category> = ["All", "Mainboard", "SME"];

  const emptyMsg =
    status === "Upcoming" && category
      ? `Abhi koi upcoming ${category} IPO announce nahi hua.`
      : status === "Live" && category
        ? `Abhi koi ${category} IPO live nahi hai.`
        : emptyText;

  return (
    <div className="mx-auto max-w-3xl px-4 py-4">
      <h1 className="text-xl font-extrabold text-slate-900">{heading}</h1>
      <p className="text-[13px] text-slate-600 mt-1 mb-4">{intro}</p>

      {showStats && (
        <div className="grid grid-cols-3 gap-2 mb-4">
          <StatCard label="Live now" value={String(liveCount)} />
          <StatCard label="Upcoming" value={String(upcomingCount)} />
          <StatCard
            label="Best GMP"
            value={bestGmp ? fmtPct(getMetrics(bestGmp).gainPct) : "—"}
            sub={bestGmp?.name}
          />
        </div>
      )}

      {showStats && <TopRetailSection items={topRetail} />}

      <div className="relative">
        <IconSearch className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="IPO search karein..."
          className="w-full rounded-2xl bg-white border border-slate-200 pl-10 pr-4 py-2.5 text-sm outline-none focus:border-emerald-500"
        />
      </div>

      {statusChips.length > 2 && (
        <div className="flex gap-2 overflow-x-auto mt-3 pb-1">
          {statusChips.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border ${
                status === s
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-white text-slate-600 border-slate-200"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {showCategoryFilter && (
        <div className="flex gap-2 overflow-x-auto mt-2 pb-1">
          {catChips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border ${
                cat === c
                  ? "bg-slate-800 text-white border-slate-800"
                  : "bg-white text-slate-600 border-slate-200"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {warnings.length > 0 && (
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-3">
          {warnings[0]}
        </p>
      )}

      {loading && base.length === 0 ? (
        <p className="text-center text-sm text-slate-500 py-10">IPO data load ho raha hai...</p>
      ) : (
        <>
          <div className="grid gap-3 mt-4 sm:grid-cols-2">
            {filtered.map((ipo) => (
              <IpoCard key={ipo.id} ipo={ipo} />
            ))}
          </div>
          {filtered.length === 0 && (
            <p className="text-center text-sm text-slate-500 py-10">{emptyMsg}</p>
          )}
        </>
      )}

    </div>
  );
}

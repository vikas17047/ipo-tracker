"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Ipo } from "@/lib/types";
import { SAMPLE_IPOS } from "@/lib/sample";
import { AUTO_REFRESH_MS, HIDE_CLOSED } from "@/lib/config";

interface IpoCtx {
  ipos: Ipo[];
  loading: boolean; // pehli baar load ho raha hai
  refreshing: boolean; // koi bhi fetch chal raha hai
  usingSample: boolean;
  warnings: string[];
  updatedAt: string | null;
  refresh: () => void;
}

const Ctx = createContext<IpoCtx | null>(null);

export function useIpos(): IpoCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useIpos must be used inside <IpoProvider>");
  return v;
}

export function IpoProvider({
  children,
  initialIpos = [],
  initialUpdatedAt = null,
}: {
  children: React.ReactNode;
  /** Server se aaya data: HTML me hi IPO list hoti hai (Google ko dikhti hai) */
  initialIpos?: Ipo[];
  initialUpdatedAt?: string | null;
}) {
  const [all, setAll] = useState<Ipo[]>(initialIpos);
  const [usingSample, setUsingSample] = useState(false);
  const [loading, setLoading] = useState(initialIpos.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialUpdatedAt);

  const inFlight = useRef(false);
  const lastAt = useRef(0);
  const hasReal = useRef(initialIpos.length > 0);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    try {
      const res = await fetch("/api/ipos", { cache: "no-store" });
      const data = (await res.json()) as {
        ipos?: Ipo[];
        warnings?: string[];
        updatedAt?: string;
      };
      setWarnings(data.warnings ?? []);
      if (data.ipos && data.ipos.length > 0) {
        hasReal.current = true;
        setAll(data.ipos);
        setUsingSample(false);
        setUpdatedAt(data.updatedAt ?? new Date().toISOString());
        try {
          localStorage.setItem(
            "ipo-cache-v2",
            JSON.stringify({ ipos: data.ipos, updatedAt: data.updatedAt ?? null }),
          );
        } catch {
          /* storage full/band ho to koi baat nahi */
        }
      } else if (!hasReal.current) {
        setAll(SAMPLE_IPOS);
        setUsingSample(true);
      }
    } catch (e) {
      setWarnings([(e as Error).message]);
      // purana real data hai to wahi dikhta rahe, warna sample
      if (!hasReal.current) {
        setAll(SAMPLE_IPOS);
        setUsingSample(true);
      }
    } finally {
      inFlight.current = false;
      lastAt.current = Date.now();
      setRefreshing(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Pichli baar ka data turant dikha do (server se naya data aane tak)
    // (purana "ipo-cache" key galat issue size ke saath tha, isliye v2 + purana hata do)
    try {
      localStorage.removeItem("ipo-cache");
    } catch {
      /* ignore */
    }
    let cacheTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      const raw = initialIpos.length === 0 ? localStorage.getItem("ipo-cache-v2") : null;
      if (raw) {
        const c = JSON.parse(raw) as { ipos?: Ipo[]; updatedAt?: string | null };
        if (c.ipos && c.ipos.length > 0) {
          cacheTimer = setTimeout(() => {
            if (hasReal.current) return;
            hasReal.current = true;
            setAll(c.ipos!);
            setUpdatedAt(c.updatedAt ?? null);
            setLoading(false);
          }, 0);
        }
      }
    } catch {
      /* kharab cache ignore */
    }
    const initialLoadTimer = setTimeout(() => load(), 0);
    // Tab khula ho to har AUTO_REFRESH_MS par silent refresh
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, AUTO_REFRESH_MS);
    // Tab wapas aaye aur data 30s se purana ho to turant refresh
    const onVis = () => {
      if (document.visibilityState === "visible" && Date.now() - lastAt.current > 30_000)
        load();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      if (cacheTimer) clearTimeout(cacheTimer);
      clearTimeout(initialLoadTimer);
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load, initialIpos.length]);

  const ipos = useMemo(
    () => (HIDE_CLOSED ? all.filter((i) => i.status !== "Closed") : all),
    [all],
  );

  const value = useMemo<IpoCtx>(
    () => ({ ipos, loading, refreshing, usingSample, warnings, updatedAt, refresh: load }),
    [ipos, loading, refreshing, usingSample, warnings, updatedAt, load],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

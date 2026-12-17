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

export function IpoProvider({ children }: { children: React.ReactNode }) {
  const [all, setAll] = useState<Ipo[]>([]);
  const [usingSample, setUsingSample] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const inFlight = useRef(false);
  const lastAt = useRef(0);
  const hasReal = useRef(false);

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
            "ipo-cache",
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
    try {
      const raw = localStorage.getItem("ipo-cache");
      if (raw) {
        const c = JSON.parse(raw) as { ipos?: Ipo[]; updatedAt?: string | null };
        if (c.ipos && c.ipos.length > 0) {
          hasReal.current = true;
          setAll(c.ipos);
          setUpdatedAt(c.updatedAt ?? null);
          setLoading(false);
        }
      }
    } catch {
      /* kharab cache ignore */
    }
    load();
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
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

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

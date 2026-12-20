"use client";

import { useCallback, useEffect, useState } from "react";

type Opt = { slug: string; name: string };
type Status = { pending: string[]; errors: { slug: string; message: string }[] };

export function RhpUploader({ options }: { options: Opt[] }) {
  const [password, setPassword] = useState("");
  const [slug, setSlug] = useState(options[0]?.slug ?? "");
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    try {
      const p = sessionStorage.getItem("rhp-pass");
      if (p) setPassword(p);
    } catch {
      /* ignore */
    }
  }, []);

  const loadStatus = useCallback(async () => {
    if (!password) return;
    try {
      const r = await fetch("/api/admin/rhp", { headers: { "x-admin-password": password }, cache: "no-store" });
      if (r.ok) setStatus(await r.json());
      else setStatus(null);
    } catch {
      /* ignore */
    }
  }, [password]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.set("password", password);
      fd.set("slug", slug);
      if (file) fd.set("file", file);
      else fd.set("link", link);
      const r = await fetch("/api/admin/rhp", { method: "POST", body: fd });
      const j = (await r.json()) as { ok?: boolean; error?: string; message?: string };
      setMsg({ ok: !!j.ok, text: j.ok ? (j.message ?? "Ho gaya") : (j.error ?? "Kuch galat hua") });
      if (j.ok) {
        try {
          sessionStorage.setItem("rhp-pass", password);
        } catch {
          /* ignore */
        }
        setLink("");
        setFile(null);
        loadStatus();
      }
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[14px]";
  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="rounded-3xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
        <label className="block text-[12px] font-semibold text-slate-700">
          Password
          <input type="password" className={input + " mt-1"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </label>
        <label className="block text-[12px] font-semibold text-slate-700">
          IPO
          <select className={input + " mt-1"} value={slug} onChange={(e) => setSlug(e.target.value)}>
            {options.map((o) => (
              <option key={o.slug} value={o.slug}>{o.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-[12px] font-semibold text-slate-700">
          RHP link (PDF ka seedha link, ya Drive share link)
          <input type="url" inputMode="url" placeholder="https://..." className={input + " mt-1"} value={link} onChange={(e) => setLink(e.target.value)} disabled={!!file} />
        </label>
        <label className="block text-[12px] font-semibold text-slate-700">
          ya PDF (4 MB tak)
          <input type="file" accept="application/pdf" className="mt-1 block w-full text-[13px]" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <button disabled={busy || !password || (!link && !file)} className="w-full rounded-full bg-emerald-600 text-white font-bold py-3 disabled:opacity-50">
          {busy ? "Bhej rahe hain..." : "Submit"}
        </button>
        {msg && <p className={`text-[13px] ${msg.ok ? "text-emerald-700" : "text-rose-600"}`}>{msg.text}</p>}
      </form>

      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-4">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-bold text-slate-900">Inbox status</p>
          <button type="button" onClick={loadStatus} className="text-[12px] font-semibold text-emerald-700">Refresh</button>
        </div>
        {!status ? (
          <p className="text-[12px] text-slate-500 mt-2">Password daalke Refresh dabao.</p>
        ) : (
          <div className="mt-2 space-y-2 text-[12px]">
            <p className="text-slate-600">Pending: {status.pending.length ? status.pending.join(", ") : "koi nahi"}</p>
            {status.errors.map((e) => (
              <p key={e.slug} className="rounded-xl bg-rose-50 text-rose-700 px-3 py-2">
                <b>{e.slug}</b>: {e.message}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

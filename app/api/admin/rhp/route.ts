import { timingSafeEqual } from "node:crypto";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const API = "https://api.github.com";

function cfg() {
  const token = process.env.GITHUB_TOKEN?.trim();
  const repo = process.env.GITHUB_REPO?.trim();
  const pass = process.env.ADMIN_PASSWORD?.trim();
  if (!token || !repo || !pass) return null;
  return { token, repo, pass, branch: process.env.GITHUB_BRANCH || "main" };
}

function passOk(given: string, real: string) {
  const a = Buffer.from(given.trim());
  const b = Buffer.from(real);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function gh(c: NonNullable<ReturnType<typeof cfg>>, path: string, init?: RequestInit) {
  return fetch(`${API}/repos/${c.repo}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${c.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
}

/** Password sahi hai, dikkat GitHub ki taraf hai: saaf batao kya karna hai */
function ghError(status: number) {
  if (status === 401) return "Password sahi hai, par GITHUB_TOKEN expire ya galat hai. Naya token Vercel me daalo aur Redeploy karo.";
  if (status === 403) return "GitHub token ko Contents: Read and write permission do.";
  if (status === 404) return "GITHUB_REPO ya GITHUB_BRANCH galat hai, ya token ko is repo ka access nahi.";
  return `GitHub error (HTTP ${status}).`;
}

const cleanSlug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

export async function GET(req: Request) {
  const c = cfg();
  if (!c) return Response.json({ error: "Server setup adhoora: ADMIN_PASSWORD, GITHUB_TOKEN, GITHUB_REPO set karo." }, { status: 500 });
  if (!passOk(req.headers.get("x-admin-password") ?? "", c.pass)) return Response.json({ error: "Password galat." }, { status: 401 });

  const r = await gh(c, `/contents/rhp-inbox?ref=${c.branch}`);
  if (!r.ok) return Response.json({ error: ghError(r.status) }, { status: 502 });
  const files = (await r.json()) as { name: string; download_url: string }[];
  const pending = files.filter((f) => /\.(pdf|txt)$/i.test(f.name) && !/^ERROR-|^README/i.test(f.name)).map((f) => f.name);
  const errors: { slug: string; message: string }[] = [];
  for (const f of files.filter((f) => /^ERROR-.+\.txt$/i.test(f.name)).slice(0, 8)) {
    const t = await fetch(f.download_url, { cache: "no-store" }).then((x) => x.text()).catch(() => "");
    errors.push({ slug: f.name.replace(/^ERROR-|\.txt$/gi, ""), message: t.trim().slice(0, 400) });
  }
  return Response.json({ pending, errors });
}

export async function POST(req: Request) {
  const c = cfg();
  if (!c) return Response.json({ error: "Server setup adhoora: ADMIN_PASSWORD, GITHUB_TOKEN, GITHUB_REPO set karo." }, { status: 500 });

  const form = await req.formData();
  if (!passOk(String(form.get("password") ?? ""), c.pass)) return Response.json({ error: "Password galat." }, { status: 401 });

  const slug = cleanSlug(String(form.get("slug") ?? ""));
  if (!slug) return Response.json({ error: "IPO ka slug chuno/likho." }, { status: 400 });

  const link = String(form.get("link") ?? "").trim();
  const file = form.get("file");
  let name: string;
  let contentB64: string;

  if (file instanceof File && file.size > 0) {
    if (file.size > 4 * 1024 * 1024)
      return Response.json(
        { error: "PDF 4 MB se badi hai (Vercel limit). RHP ka link paste karo, ya badi PDF GitHub app se seedha rhp-inbox/ me upload karo." },
        { status: 413 },
      );
    name = `${slug}.pdf`;
    contentB64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  } else if (/^https?:\/\/\S+$/i.test(link)) {
    name = `${slug}.txt`;
    contentB64 = Buffer.from(link + "\n").toString("base64");
  } else {
    return Response.json({ error: "RHP ka https:// link paste karo ya PDF chuno." }, { status: 400 });
  }

  const path = `/contents/rhp-inbox/${name}`;
  const existing = await gh(c, `${path}?ref=${c.branch}`);
  const sha = existing.ok ? ((await existing.json()) as { sha?: string }).sha : undefined;
  const put = await gh(c, path, {
    method: "PUT",
    body: JSON.stringify({ message: `rhp: ${name}`, content: contentB64, branch: c.branch, ...(sha ? { sha } : {}) }),
  });
  if (!put.ok) {
    const t = await put.text().catch(() => "");
    return Response.json({ error: `${ghError(put.status)} ${t.slice(0, 160)}` }, { status: 502 });
  }

  await gh(c, `/actions/workflows/rhp-review.yml/dispatches`, {
    method: "POST",
    body: JSON.stringify({ ref: c.branch }),
  }).catch(() => null);

  return Response.json({ ok: true, name, message: "Submit ho gaya. 1-3 minute me review site par aa jayega." });
}

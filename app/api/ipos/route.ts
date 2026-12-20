import { getIpos } from "@/lib/nse";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: Request) {
  const debugRequested = new URL(req.url).searchParams.get("debug") === "1";
  const debugToken = process.env.IPO_DEBUG_TOKEN;
  const debug = debugRequested && !!debugToken && req.headers.get("authorization") === `Bearer ${debugToken}`;

  // Debug output triggers uncached upstream fetches; do not expose it publicly.
  if (debugRequested && !debug) {
    return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const { ipos, warnings, debug: dbg } = await getIpos(debug);
    const ok = ipos.length > 0;
    return Response.json(
      { ipos, warnings, updatedAt: new Date().toISOString(), ...(debug ? { debug: dbg } : {}) },
      {
        headers: {
          "Cache-Control": ok && !debug
            ? "public, s-maxage=60, stale-while-revalidate=300"
            : "no-store",
        },
      }
    );
  } catch (e) {
    return Response.json(
      { ipos: [], warnings: [(e as Error).message], updatedAt: new Date().toISOString() },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}

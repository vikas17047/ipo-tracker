import { getIpos } from "@/lib/nse";
import { withSnapshot } from "@/lib/snapshot";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";
export const maxDuration = 30;

export async function GET(req: Request) {
  const debug = new URL(req.url).searchParams.get("debug") === "1";
  try {
    const { ipos: live, warnings, debug: dbg } = await getIpos(debug);
    const ipos = withSnapshot(live);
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

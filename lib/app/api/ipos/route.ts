import { getIpos } from "@/lib/nse";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

export async function GET() {
  try {
    const { ipos, warnings } = await getIpos();
    const ok = ipos.length > 0;
    return Response.json(
      { ipos, warnings, updatedAt: new Date().toISOString() },
      {
        headers: {
          "Cache-Control": ok
            ? "public, s-maxage=300, stale-while-revalidate=600"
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

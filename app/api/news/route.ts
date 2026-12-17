import news from "@/data/news.json";

// data/news.json ko GitHub Actions har 6 ghante me update karke commit karta hai.
export async function GET() {
  return Response.json(news, {
    headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1800" },
  });
}

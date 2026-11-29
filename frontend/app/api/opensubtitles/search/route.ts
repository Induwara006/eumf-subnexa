import { searchEnglish } from "@/lib/opensubtitles";

// Public search: only lists English subtitle options. Nothing is downloaded here.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return Response.json({ items: [] });
  try {
    const items = await searchEnglish(q, url.searchParams.get("year") ?? "");
    return Response.json({ items });
  } catch {
    return Response.json({ items: [] });
  }
}

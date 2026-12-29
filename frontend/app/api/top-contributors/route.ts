import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic"; // counted per request, then cached by the CDN for 10 minutes below

const SKIP = /^(anonymous|unknown|guest|n\/a)$/i;

// Top 5 names by number of subtitles in the library ("Translated by ..." on each card).
export async function GET() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) return NextResponse.json({ contributors: [] });
  const counts = new Map<string, { name: string; count: number }>();
  try {
    for (let offset = 0; offset < 10000; offset += 1000) {
      const res = await fetch(`${url}/rest/v1/subnexa_library_items?select=translated_by&translated_by=not.is.null&order=id&limit=1000&offset=${offset}`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error("count failed");
      const rows = (await res.json()) as Array<{ translated_by?: string | null }>;
      for (const r of rows) {
        const name = (r.translated_by || "").trim().replace(/\s+/g, " ").slice(0, 40);
        if (!name || SKIP.test(name)) continue;
        const k = name.toLowerCase();
        counts.set(k, { name: counts.get(k)?.name ?? name, count: (counts.get(k)?.count ?? 0) + 1 });
      }
      if (rows.length < 1000) break;
    }
  } catch {
    return NextResponse.json({ contributors: [] }, { status: 502 }); // not cached
  }
  const contributors = [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 5);
  return NextResponse.json({ contributors }, { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" } });
}

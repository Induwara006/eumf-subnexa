import { NextResponse } from "next/server";
import { getTmdb } from "@/lib/tmdb";

export const runtime = "nodejs";
export const maxDuration = 30;

type Entry = { id: string; kind: "movie" | "tv"; title: string; year: string };

// Genres for library titles that have none stored, looked up on TMDB (cached a week per title).
// Titles that TMDB cannot match exactly simply get no genres.
export async function POST(req: Request) {
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ genres: {} }, { status: 400 }); }
  const raw = Array.isArray((body as { items?: unknown })?.items) ? ((body as { items: unknown[] }).items) : [];
  const entries: Entry[] = raw.slice(0, 60).flatMap((e) => {
    const o = e as Record<string, unknown>;
    if (typeof o?.id !== "string" && typeof o?.id !== "number") return [];
    if (typeof o.title !== "string" || !o.title.trim() || o.title.length > 100) return [];
    const year = typeof o.year === "string" && /^\d{4}$/.test(o.year) ? o.year : "";
    return [{ id: String(o.id).slice(0, 64), kind: o.kind === "tv" ? "tv" : "movie", title: o.title.trim(), year } as Entry];
  });
  const genres: Record<string, string[]> = {};
  for (let i = 0; i < entries.length; i += 6) {
    await Promise.all(entries.slice(i, i + 6).map(async (e) => {
      const info = await getTmdb(e.kind, e.title, e.kind === "movie" ? e.year : "");
      const list = (info?.genres || "").split(",").map((g) => g.trim()).filter(Boolean);
      if (list.length) genres[e.id] = list;
    }));
  }
  return NextResponse.json({ genres }, { headers: { "Cache-Control": "no-store" } });
}

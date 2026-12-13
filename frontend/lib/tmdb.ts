// Server-only: TMDB details and cast. Uses TMDB_READ_ACCESS_TOKEN (same as the poster search).
import "server-only";
import { unstable_cache } from "next/cache";
import { filmSlug } from "./library-slug";

export type Cast = { name: string; role: string; photo: string | null };
export type TmdbInfo = {
  overview: string; rating: string | null; genres: string; firstDate: string; cast: Cast[]; trailer: string | null;
  episode: { name: string; overview: string; airDate: string } | null;
};

async function api(path: string) {
  const token = process.env.TMDB_READ_ACCESS_TOKEN;
  if (!token) throw new Error("TMDB token missing");
  const res = await fetch(`https://api.themoviedb.org/3/${path}`, {
    headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("TMDB request failed");
  return res.json();
}

// Errors are thrown so they are not cached. Only an exact title match is accepted.
async function load(kind: "movie" | "tv", title: string, year: string, season: number, episode: number): Promise<TmdbInfo | null> {
  const q = new URLSearchParams({ query: title, include_adult: "false" });
  if (kind === "movie" && /^\d{4}$/.test(year)) q.set("year", year);
  const found = await api(`search/${kind}?${q}`);
  const hit = found?.results?.find((r: Record<string, string>) =>
    [r.title, r.name, r.original_title, r.original_name].some((n) => n && filmSlug(n) === filmSlug(title)));
  if (!hit) return null;
  const credits = kind === "tv" ? "aggregate_credits" : "credits";
  const d = await api(`${kind}/${hit.id}?append_to_response=${credits},videos`);
  if (!d) return null;
  const ep = kind === "tv" && episode >= 0 ? await api(`tv/${hit.id}/season/${season}/episode/${episode}`) : null;
  return {
    trailer: (d.videos?.results || []).find((v: { site: string; type: string; key: string }) =>
      v.site === "YouTube" && v.type === "Trailer" && /^[\w-]{6,20}$/.test(v.key))?.key ?? null,
    overview: d.overview || "",
    rating: d.vote_average ? Number(d.vote_average).toFixed(1) : null,
    genres: (d.genres || []).map((g: { name: string }) => g.name).join(", "),
    firstDate: d.first_air_date || d.release_date || "",
    cast: (d[credits]?.cast || []).slice(0, 12).map((c: { name: string; character?: string; roles?: { character: string }[]; profile_path?: string }) => ({
      name: c.name,
      role: c.character || c.roles?.[0]?.character || "",
      photo: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null,
    })),
    episode: ep ? { name: ep.name || "", overview: ep.overview || "", airDate: ep.air_date || "" } : null,
  };
}

const cached = unstable_cache(load, ["tmdb-info-v2"], { revalidate: 60 * 60 * 24 * 7 });

export async function getTmdb(kind: "movie" | "tv", title: string, year = "", season = -1, episode = -1) {
  try { return await cached(kind, title, year, season, episode); } catch { return null; }
}

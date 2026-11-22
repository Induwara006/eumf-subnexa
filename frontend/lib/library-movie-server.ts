// SUBNEXA_MOVIE_SLUG_V1: server-side lookups between a movie's slug and its library id.
// Returns null on any problem so pages can fall back to a 404 or to the old URL.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function selectOne(filter: string, column: "id" | "movie_slug"): Promise<string | null> {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) return null;
  try {
    const response = await fetch(`${url}/rest/v1/subnexa_library_items?${filter}&select=${column}&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    const rows = (await response.json()) as Array<Record<string, string | null>>;
    const value = rows[0]?.[column];
    return typeof value === "string" && value ? value : null;
  } catch {
    return null;
  }
}

export async function getFilmIdBySlug(slug: string): Promise<string | null> {
  if (!SLUG.test(slug) || slug.length > 80) return null;
  return selectOne(`movie_slug=eq.${encodeURIComponent(slug)}`, "id");
}

export async function getMovieSlugById(id: string): Promise<string | null> {
  if (!UUID.test(id)) return null;
  return selectOne(`id=eq.${id}`, "movie_slug");
}

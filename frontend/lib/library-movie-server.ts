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

// SUBNEXA_SLUG_SYNC_V1: keep movie_slug in step with the title, and remember old slugs so old links redirect.
// Needs MOVIE_SLUG_HISTORY.sql (column movie_slug_history). Every function fails soft.
import { filmSlug, isGenericTitle } from "./library-slug";

function dbConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) return null;
  return { url, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" } };
}

export async function getIdByOldSlug(slug: string): Promise<string | null> {
  const c = dbConfig();
  if (!c || !SLUG.test(slug) || slug.length > 80) return null;
  try {
    const r = await fetch(`${c.url}/rest/v1/subnexa_library_items?movie_slug_history=cs.%7B${slug}%7D&select=id&limit=1`, { headers: c.headers, cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const rows = (await r.json()) as Array<{ id: string }>;
    return rows[0]?.id ?? null;
  } catch { return null; }
}

/** Gives the item the slug its current title/year deserve. Returns the slug now stored, or null. */
export async function syncMovieSlug(id: string, title: string, year?: string | null): Promise<string | null> {
  const c = dbConfig();
  if (!c || !UUID.test(id) || isGenericTitle(title, year)) return null;
  try {
    const cur = await fetch(`${c.url}/rest/v1/subnexa_library_items?id=eq.${id}&select=movie_slug,movie_slug_history&limit=1`, { headers: c.headers, cache: "no-store", signal: AbortSignal.timeout(10000) });
    const row = cur.ok ? ((await cur.json()) as Array<{ movie_slug?: string | null; movie_slug_history?: string[] | null }>)[0] : undefined;
    if (!row) return null;
    const base = filmSlug(title, year).slice(0, 60);
    const old = row.movie_slug || null;
    if (old && (old === base || old.replace(/-\d+$/, "") === base)) return old; // already right
    for (let n = 1; n <= 20; n++) {
      const candidate = n === 1 ? base : `${base}-${n}`;
      const taken = await fetch(`${c.url}/rest/v1/subnexa_library_items?movie_slug=eq.${candidate}&id=neq.${id}&select=id&limit=1`, { headers: c.headers, cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!taken.ok) return null;
      if (((await taken.json()) as unknown[]).length) continue;
      const history = [...new Set([...(row.movie_slug_history || []), ...(old ? [old] : [])])].filter(s => s !== candidate);
      const patch = await fetch(`${c.url}/rest/v1/subnexa_library_items?id=eq.${id}`, {
        method: "PATCH", headers: { ...c.headers, Prefer: "return=minimal" },
        body: JSON.stringify({ movie_slug: candidate, movie_slug_history: history }), signal: AbortSignal.timeout(10000),
      });
      if (patch.ok) return candidate;
      if (patch.status !== 409) return null; // 409 = someone took it a moment ago: try the next number
    }
  } catch { /* leave the item as it is */ }
  return null;
}

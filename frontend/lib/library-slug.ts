// SUBNEXA_FILM_PAGE_V1
// Film page URLs look like /library/movie/the-matrix-1999-<id>. The id (a UUID) is what the
// page really uses; the readable part only names the page and can be rewritten after a rename.
export function filmSlug(title: string, year?: string | null) {
  const base = `${title} ${year ?? ""}`
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return base || "subtitle";
}

// SUBNEXA_MOVIE_SLUG_V1: readable movie URLs, e.g. /movies/the-odyssey-2026-sinhala-subtitles.
// The slug is stored in subnexa_library_items.movie_slug (see MOVIE_SLUGS.sql).
export const MOVIE_URL_SUFFIX = "-sinhala-subtitles";

export function moviePath(slug: string) {
  return `/movies/${slug}${MOVIE_URL_SUFFIX}`;
}

/** The slug inside a /movies/<param> URL, or null if the param is not a valid movie URL. */
export function movieSlugFromParam(param: string) {
  if (!param.endsWith(MOVIE_URL_SUFFIX)) return null;
  const slug = param.slice(0, -MOVIE_URL_SUFFIX.length);
  return slug.length > 0 && slug.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null;
}

// Names the cleaner could not read (e.g. "Translated subtitles"): never put these in the sitemap.
export function isGenericTitle(title: string, year?: string | null) {
  const base = filmSlug(title, year);
  return base === "subtitle" || base.length < 2 || /^(translated-subtitles?|untitled|subtitles?|srt|new-subtitle)(-\d{4})?$/.test(base);
}

// One description for every film/episode page: English plus the Sinhala spellings people search.
export function subtitleDescription(name: string, format = "SRT") {
  return `Download ${name} Sinhala subtitles (${format}) free. සිංහල උපසිරැසි / සිංහල සබ්ටයිටල් / Sinhala sub download. No sign-in needed.`;
}

export function filmPath(item: { id: string | number; title: string; year?: string | null; movie_slug?: string | null }) {
  if (item.movie_slug) return moviePath(item.movie_slug);
  // Old style, used until an item has a movie_slug.
  return `/library/movie/${filmSlug(item.title, item.year)}-${item.id}`;
}


export function filmIdFromKey(key: string) {
  const match = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(key);
  return match ? match[1].toLowerCase() : null;
}

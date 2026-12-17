// SUBNEXA_EPISODE_PAGE_V1: /tv-series/<show>/season-1/episode-2-sinhala-subtitles
import { filmSlug } from "./library-slug";

export function episodeNumber(item: { title: string; episode_number?: number | null }) {
  if (typeof item.episode_number === "number") return item.episode_number;
  const match = /S\d{1,2}E(\d{1,3})/i.exec(item.title);
  return match ? Number(match[1]) : null;
}

export function episodePath(seriesTitle: string, season: number, episode: number) {
  return `/tv-series/${filmSlug(seriesTitle)}/season-${season}/episode-${episode}-sinhala-subtitles`;
}

// SUBNEXA_TV_RENAME_V1: "56 Days S01E03" -> show "56-days", season 1, episode 3 (same split the library uses).
export function parseEpisodeTitle(title: string) {
  const m = /^(.*?)[\s._-]+S(\d{1,2})E(\d{1,3})\b/i.exec(title.trim());
  if (!m || !m[1].trim()) return null;
  return { series: m[1].trim(), season: Number(m[2]), episode: Number(m[3]), show: filmSlug(m[1]) };
}

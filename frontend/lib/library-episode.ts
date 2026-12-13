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

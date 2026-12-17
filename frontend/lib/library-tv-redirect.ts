import { notFound, permanentRedirect } from "next/navigation";
import { episodePath, parseEpisodeTitle } from "./library-episode";
import { findRenamedTitle } from "./library-movie-server";
import { getSeasonKey } from "./library-public-server";

/** An old episode URL (the episode was renamed): go to its new URL, or 404. Never returns. */
export async function redirectRenamedEpisode(show: string, season: number, episode: number, here: string): Promise<never> {
  const title = await findRenamedTitle(`${show}|${season}|${episode}`);
  const now = title ? parseEpisodeTitle(title) : null;
  if (now) {
    const target = episodePath(now.series, now.season, now.episode);
    if (target !== here) permanentRedirect(target);
  }
  notFound();
}

/** An old season URL like /library/tv-series/old-show-season-1. Never returns. */
export async function redirectRenamedSeason(key: string): Promise<never> {
  const m = /^(.+)-season-(\d{1,2})$/.exec(key);
  const title = m ? await findRenamedTitle(`${m[1]}|${Number(m[2])}`) : null;
  const now = title ? parseEpisodeTitle(title) : null;
  const newKey = now ? await getSeasonKey(now.show, now.season) : null;
  if (newKey && newKey !== key) permanentRedirect(`/library/tv-series/${newKey}`);
  notFound();
}

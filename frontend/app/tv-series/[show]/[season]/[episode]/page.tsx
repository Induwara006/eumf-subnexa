import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import FilmDownloadPage from "@/components/FilmDownloadPage";
import TrailerButton from "@/components/TrailerButton";
import TitleExtras from "@/components/TitleExtras";
import { episodeNumber, episodePath } from "@/lib/library-episode";
import { redirectRenamedEpisode } from "@/lib/library-tv-redirect";
import { subtitleDescription } from "@/lib/library-slug";
import { getPublicFilm } from "@/lib/library-film-server";
import { getSeason, getSeasonKey } from "@/lib/library-public-server";
import { SITE_ORIGIN } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ show: string; season: string; episode: string }> };

const resolve = cache(async (show: string, season: string, episode: string) => {
  const s = /^season-(\d{1,2})$/.exec(season);
  const e = /^episode-(\d{1,3})-sinhala-subtitles$/.exec(episode);
  if (!s || !e) notFound();
  const key = await getSeasonKey(show, Number(s[1]));
  const here = `/tv-series/${show}/${season}/${episode}`;
  if (!key) return redirectRenamedEpisode(show, Number(s[1]), Number(e[1]), here);
  const data = await getSeason(key);
  if (!data) throw new Error("Subtitle library temporarily unavailable. Please retry.");
  const versions = (data.items || []).filter((i) => episodeNumber(i) === Number(e[1]));
  if (!versions.length) return redirectRenamedEpisode(show, Number(s[1]), Number(e[1]), here);
  const item = await getPublicFilm(versions[0].id);
  if (!item) notFound();
  const series = data.series_title || show;
  return {
    item, key, series, season: Number(s[1]), episode: Number(e[1]),
    others: (data.items || []).map(episodeNumber),
  };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params;
  const r = await resolve(p.show, p.season, p.episode);
  const code = `S${String(r.season).padStart(2, "0")}E${String(r.episode).padStart(2, "0")}`;
  const name = `${r.series} Season ${r.season} Episode ${r.episode}`;
  const title = `${name} (${code}) Sinhala Subtitles | SubNexa`;
  const description = subtitleDescription(`${r.series} ${code}`);
  const url = SITE_ORIGIN + episodePath(r.series, r.season, r.episode);
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "SubNexa", type: "website",
      ...(r.item.poster_url ? { images: [`${SITE_ORIGIN}/api${r.item.poster_url}`] } : {}) },
  };
}

export default async function EpisodePage({ params }: Props) {
  const p = await params;
  const r = await resolve(p.show, p.season, p.episode);
  const numbers = [...new Set(r.others.filter((n): n is number => n !== null))].sort((a, b) => a - b);
  return (
    <FilmDownloadPage
      key={r.item.id}
      id={r.item.id}
      initialItem={r.item}
      trailer={<TrailerButton kind="tv" title={r.series} />}
      summary={<TitleExtras part="summary" kind="tv" title={r.series} season={r.season} episode={r.episode} />}
      details={<>
        <TitleExtras part="cast" kind="tv" title={r.series} season={r.season} episode={r.episode} />
        <nav aria-label="Episodes" className="flex flex-wrap gap-3 text-sm text-body">
          <Link href={`/library/tv-series/${r.key}`} className="underline">{r.series} Season {r.season}</Link>
          {numbers.filter((n) => n !== r.episode).map((n) => (
            <Link key={n} href={episodePath(r.series, r.season, n)}>Episode {n}</Link>
          ))}
        </nav>
      </>}
    />
  );
}

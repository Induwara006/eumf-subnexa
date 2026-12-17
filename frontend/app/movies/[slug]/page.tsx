// SUBNEXA_MOVIE_SLUG_V1: /movies/the-odyssey-2026-sinhala-subtitles
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import FilmDownloadPage from "@/components/FilmDownloadPage";
import TrailerButton from "@/components/TrailerButton";
import TitleExtras from "@/components/TitleExtras";
import MovieDetails from "@/components/MovieDetails";
import { getPublicFilm } from "@/lib/library-film-server";
import { getFilmIdBySlug, getIdByOldSlug, getMovieSlugById } from "@/lib/library-movie-server";
import { isGenericTitle, moviePath, movieSlugFromParam, subtitleDescription } from "@/lib/library-slug";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const ORIGIN = "https://subnexa.lk";
type Props = { params: Promise<{ slug: string }> };

async function resolveFilm(param: string) {
  const slug = movieSlugFromParam(param);
  if (!slug) notFound();
  let id = await getFilmIdBySlug(slug);
  if (!id) {
    // A renamed film: send the old URL to the new one.
    id = await getIdByOldSlug(slug);
    const current = id ? await getMovieSlugById(id) : null;
    if (current && current !== slug) permanentRedirect(moviePath(current));
    notFound();
  }
  const item = await getPublicFilm(id);
  if (!item) notFound();
  return { item, canonical: ORIGIN + moviePath(slug) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { item, canonical } = await resolveFilm((await params).slug);
  const name = `${item.title}${item.year ? ` (${item.year})` : ""}`;
  const title = `${name} Sinhala Subtitles | සිංහල උපසිරැසි | SubNexa`;
  const description = subtitleDescription(name, item.format.toUpperCase());
  const image = item.poster_url ? `${ORIGIN}/api${item.poster_url}` : undefined;
  return {
    title: { absolute: title }, description,
    ...(isGenericTitle(item.title, item.year) ? { robots: { index: false, follow: true } } : {}),
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website", siteName: "SubNexa",
      ...(image ? { images: [{ url: image, alt: `${name} poster` }] } : {}) },
    twitter: { card: image ? "summary_large_image" : "summary", title, description,
      ...(image ? { images: [image] } : {}) },
  };
}

export default async function Page({ params }: Props) {
  const { item } = await resolveFilm((await params).slug);
  return (
    <FilmDownloadPage key={item.id} id={item.id} initialItem={item}
      trailer={<TrailerButton kind="movie" title={item.title} year={item.year} />}
      summary={<MovieDetails part="summary" title={item.title} year={item.year} synopsisSi={item.synopsis_si} />}
      details={<>
        <MovieDetails part="facts" title={item.title} year={item.year} />
        <TitleExtras part="cast" kind="movie" title={item.title} year={item.year} />
      </>} />
  );
}

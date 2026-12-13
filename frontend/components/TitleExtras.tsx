// Server component: cast (and, for TV, series and episode details) from TMDB.
import { getTmdb } from "@/lib/tmdb";

type Props = { kind: "movie" | "tv"; title: string; year?: string | null; season?: number; episode?: number; card?: boolean; part?: "summary" | "cast" };

export default async function TitleExtras({ kind, title, year, season, episode, card, part }: Props) {
  const d = await getTmdb(kind, title, year ?? "", season, episode);
  if (!d || (part === "summary" && kind !== "tv") || (part === "cast" && !d.cast.length)) return null;
  return (
    <section className={card ? "sn-card mt-6 space-y-6 rounded-2xl p-5 sm:p-8" : part === "summary" ? "space-y-4" : "space-y-6 border-t border-border pt-6"} aria-label="Details and cast">
      {kind === "tv" && part !== "cast" && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">About {title}</h2>
          <p className="text-xs text-content-tertiary">
            {[d.rating && `★ ${d.rating}/10 TMDB`, d.genres, d.firstDate && `First aired ${d.firstDate}`].filter(Boolean).join(" · ")}
          </p>
          {d.overview && <p className="max-w-3xl text-sm leading-relaxed text-body">{d.overview}</p>}
          {d.episode?.overview && (
            <div>
              <h3 className="text-sm font-semibold">Episode {episode}: {d.episode.name}</h3>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-body">{d.episode.overview}</p>
              {d.episode.airDate && <p className="mt-1 text-xs text-content-tertiary">Aired {d.episode.airDate}</p>}
            </div>
          )}
        </div>
      )}
      {part !== "summary" && d.cast.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold">Cast</h2>
          <ul className="mt-4 grid grid-cols-3 gap-4 md:grid-cols-4 lg:grid-cols-6">
            {d.cast.map((c, i) => (
              <li key={`${c.name}-${i}`} className="text-center">
                {c.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.photo} alt={c.name} loading="lazy" className="mx-auto size-20 rounded-full object-cover" />
                ) : (
                  <div className="mx-auto flex size-20 items-center justify-center rounded-full border border-border text-xl text-content-tertiary">{c.name[0]}</div>
                )}
                <p className="mt-2 text-xs font-semibold">{c.name}</p>
                <p className="text-[11px] text-content-tertiary">{c.role}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {part !== "summary" && <p className="text-[10px] text-content-tertiary">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>}
    </section>
  );
}

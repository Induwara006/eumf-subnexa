// Server component (uses the server-only OMDb helper). Passed from the movie page as the `details` prop of <FilmDownloadPage> (renders above the Download button).
import { getOmdb } from "@/lib/omdb";

export default async function MovieDetails({ title, year, synopsisSi, part }: { title: string; year?: string | null; synopsisSi?: string | null; part?: "summary" | "facts" }) {
  const d = await getOmdb(title, year);
  const si = synopsisSi?.trim();
  if (part === "facts" ? !d : !d && !si) return null;

  const chips = d ? [d.rating && `★ ${d.rating}/10 IMDb`, d.rated, d.runtime, d.genre].filter(Boolean) as string[] : [];
  const facts = d && part !== "summary" ? ([
    ["Director", d.director], ["Writer", d.writer],
    ["Language", d.language], ["Released", d.released], ["Country", d.country],
  ] as const).filter(([, v]) => v) : [];

  return (
    <section className={part === "facts" ? "space-y-5 border-t border-border pt-6" : "space-y-4"} aria-label={part === "facts" ? "Movie facts" : "Movie details"}>
      {part !== "facts" && (<>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {chips.map(c => <span key={c} className="rounded-full border border-border px-3 py-1 text-xs text-body">{c}</span>)}
        </div>
      )}
      {si && (
        <div>
          <h2 className="text-sm font-semibold">කෙටි හැඳින්වීම</h2>
          <p lang="si" className="mt-2 whitespace-pre-line text-[16px] leading-8 text-ink/90">{si}</p>
        </div>
      )}
      {d?.plot && (
        <div>
          <h2 className="text-sm font-semibold">Plot</h2>
          <p className="mt-2 text-sm leading-relaxed text-body">{d.plot}</p>
        </div>
      )}
      </>)}
      {facts.length > 0 && (
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {facts.map(([k, v]) => (
            <div key={k}><dt className="text-xs text-content-tertiary">{k}</dt><dd className="text-sm text-ink/90">{v}</dd></div>
          ))}
        </dl>
      )}
      {d && part !== "summary" && <p className="text-[10px] text-content-tertiary">Details provided by OMDb.</p>}
    </section>
  );
}

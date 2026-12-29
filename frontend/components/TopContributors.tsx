"use client";

import { useEffect, useState } from "react";
import Reveal from "./Reveal";

type Contributor = { name: string; count: number };

// Gold, silver and bronze for 1-3; 4 and 5 stay plain.
const badge = [
  "bg-gradient-to-br from-[#f8dc7e] to-[#b98a1f] text-[#2b1d00]",
  "bg-gradient-to-br from-[#f1f3f6] to-[#98a1ac] text-[#20242a]",
  "bg-gradient-to-br from-[#e6a979] to-[#8a4f24] text-[#2a1405]",
];

export default function TopContributors() {
  const [list, setList] = useState<Contributor[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/top-contributors", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : { contributors: [] }))
      .then((d: { contributors?: Contributor[] }) => setList(Array.isArray(d.contributors) ? d.contributors.slice(0, 5) : []))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  if (!list.length) return null;
  return (
    <section aria-label="Our top contributors" className="mx-auto w-full max-w-[1200px] px-5 pb-24 sm:px-8">
      <Reveal>
        <h2 className="font-display text-balance text-[clamp(2rem,4vw,3.2rem)] font-semibold leading-[1.02] tracking-[-0.035em]">Our top contributors</h2>
        <p className="mt-4 max-w-xl text-pretty text-[16px] leading-relaxed text-body">The people who have shared the most Sinhala subtitles with the library.</p>
      </Reveal>
      <Reveal delay={0.08}>
        <ol className="sn-card mt-8 divide-y divide-border/70 overflow-hidden rounded-2xl">
          {list.map((c, i) => (
            <li key={c.name} className="flex items-center gap-4 px-5 py-4 sm:px-6">
              <span aria-label={`Rank ${i + 1}`} className={`font-display grid size-10 shrink-0 place-items-center rounded-full text-[15px] font-bold ${badge[i] ?? "border border-border text-body"}`}>{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-[17px] font-medium">{c.name}</span>
              <span className="shrink-0 text-sm text-body">{c.count} {c.count === 1 ? "subtitle" : "subtitles"}</span>
            </li>
          ))}
        </ol>
      </Reveal>
    </section>
  );
}

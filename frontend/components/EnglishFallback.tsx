"use client";

import { useEffect, useState } from "react";
import { Languages, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

// Studio is the home page ("/") once the user is signed in.
const STUDIO_PATH = "/";

type EnglishSub = { fileId: number; release: string; downloads: number; title: string; year: string };

/**
 * Shown under "No subtitles found" in the library search. Lists English subtitles for the search text;
 * "Generate Sinhala subtitle" saves the choice, signs the visitor in if needed, then Studio downloads
 * the English file and starts translating it.
 */
export default function EnglishFallback({ query, api }: { query: string; api: string }) {
  const [items, setItems] = useState<EnglishSub[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const q = query.trim();

  useEffect(() => {
    setNotice("");
    if (q.length < 2) { setItems([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setBusy(true);
      try {
        const reply = await fetch(`/api/opensubtitles/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal, cache: "no-store",
        });
        const data = reply.ok ? ((await reply.json()) as { items?: EnglishSub[] }) : { items: [] };
        if (!controller.signal.aborted) setItems(data.items ?? []);
      } catch {
        if (!controller.signal.aborted) setItems([]);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, 400);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [q]);

  async function generate(item: EnglishSub) {
    try {
      localStorage.setItem("sn_pending_en", JSON.stringify({
        fileId: item.fileId, title: item.title, year: item.year, ts: Date.now(),
      }));
    } catch {
      setNotice("Your browser blocked saving this choice. Allow site storage and try again.");
      return;
    }
    const session = await fetch(`${api}/subnexa-auth/session`, { credentials: "include", cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null);
    if (session?.signed_in === true) {
      if (window.location.pathname === STUDIO_PATH) window.dispatchEvent(new Event("sn-pending-en"));
      else window.location.href = STUDIO_PATH;
      return;
    }
    // Not signed in: go to Google sign-in in this same tab (no popup). The choice stays saved for
    // 30 minutes; after sign-in the home page opens Studio, which picks it up and starts translating.
    window.location.href = `${api}/subnexa-auth/login`;
  }

  if (busy) return <Loader2 className="size-4 animate-spin text-ink/50" aria-label="Searching English subtitles" />;
  if (items.length === 0) return null;

  return (
    <div className="mt-4 w-full max-w-xl space-y-2 text-left">
      <p className="text-xs text-ink/60">
        There is no Sinhala subtitle yet. Pick an English one and SubNexa will translate it for you:
      </p>
      {items.map(item => (
        <div key={item.fileId} className="flex items-center gap-3 rounded-md border border-border p-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-ink" title={item.title}>
              {item.title}{item.year ? ` (${item.year})` : ""}
            </p>
            <p className="truncate text-[11px] text-ink/50" title={item.release}>
              {[item.release, `${item.downloads.toLocaleString()} downloads`].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Button size="sm" className="h-8 shrink-0 gap-1.5 text-xs" onClick={() => void generate(item)}>
            <Languages className="size-3.5" />Generate Sinhala subtitle
          </Button>
        </div>
      ))}
      {notice && <p role="status" className="text-xs text-primary">{notice}</p>}
    </div>
  );
}

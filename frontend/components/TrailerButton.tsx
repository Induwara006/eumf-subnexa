// Server component: "Watch trailer" link, shown only when TMDB has a YouTube trailer.
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTmdb } from "@/lib/tmdb";

export default async function TrailerButton({ kind, title, year }: { kind: "movie" | "tv"; title: string; year?: string | null }) {
  const d = await getTmdb(kind, title, year ?? "");
  if (!d?.trailer) return null;
  return (
    <Button asChild size="lg" variant="outline" className="gap-2 rounded-[5px]">
      <a href={`https://www.youtube.com/watch?v=${d.trailer}`} target="_blank" rel="noopener noreferrer">
        <Play className="size-4" />Watch trailer
      </a>
    </Button>
  );
}

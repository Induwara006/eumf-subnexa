"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";

export type LibraryRow<T> = { id: string; title: string; items: T[]; onViewAll?: () => void };

function Row<T extends { id: string | number }>({ row, renderCard }: { row: LibraryRow<T>; renderCard: (item: T) => ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = scroller.current;
    if (el) setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);
  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure, row.items.length]);

  const move = (dir: 1 | -1) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section aria-label={row.title} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{row.title}</h2>
        <div className="flex items-center gap-1.5">
          {row.onViewAll && <Button type="button" variant="ghost" size="sm" onClick={row.onViewAll}>View all</Button>}
          <Button type="button" variant="outline" size="icon-sm" className="hidden sm:inline-flex" aria-label={`Scroll ${row.title} left`} disabled={!edge.left} onClick={() => move(-1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="icon-sm" className="hidden sm:inline-flex" aria-label={`Scroll ${row.title} right`} disabled={!edge.right} onClick={() => move(1)}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
      <div ref={scroller} onScroll={measure} className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-3 [scrollbar-width:thin]">
        {row.items.map((item) => (
          <div key={item.id} className="w-[150px] shrink-0 snap-start sm:w-[170px] [&>*]:h-full">{renderCard(item)}</div>
        ))}
      </div>
    </section>
  );
}

export function LibraryRows<T extends { id: string | number }>({ rows, renderCard }: { rows: LibraryRow<T>[]; renderCard: (item: T) => ReactNode }) {
  return <div className="space-y-8">{rows.map((row) => <Row key={row.id} row={row} renderCard={renderCard} />)}</div>;
}

"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Scrolls its row by a screen with round arrows on the edges; an arrow shows only when there is more that way. */
export function RailScroller({ children }: { children: React.ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const update = () =>
      setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);

    return () => {
      el.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, []);

  const scroll = (direction: 1 | -1) => row.current?.scrollBy({ left: direction * row.current.clientWidth * 0.9, behavior: "smooth" });

  return (
    <div className="relative">
      <div ref={row} className="no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto pb-2 sm:gap-3">
        {children}
      </div>
      {!edges.start && <Arrow side="left" onClick={() => scroll(-1)} />}
      {!edges.end && <Arrow side="right" onClick={() => scroll(1)} />}
    </div>
  );
}

function Arrow({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeftIcon : ChevronRightIcon;

  return (
    <button
      type="button"
      aria-hidden
      tabIndex={-1}
      onClick={onClick}
      className={`absolute top-[38%] hidden size-11 items-center justify-center rounded-full bg-surface shadow-[0_4px_16px_rgba(35,33,28,0.15)] hover:scale-105 sm:flex ${side === "left" ? "-left-4" : "-right-4"}`}
    >
      <Icon className="size-5" />
    </button>
  );
}

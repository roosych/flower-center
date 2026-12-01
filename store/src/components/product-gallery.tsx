"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Image from "next/image";
import { FadeImage } from "./fade-image";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { EdgeArrow, useScrollEdges } from "./edge-arrow";

type Photo = { thumb: string; large: string };

/**
 * A product's photos: the big one turns over with a swipe (a row that snaps photo by photo) or the arrows on it,
 * with "3 / 7" in the corner; under it the thumbnails, a row with arrows of its own once they do not fit, which
 * follows the photo shown so the chosen thumbnail is always in sight.
 */
/** `badge`: drawn over the photo's top left corner (the sale's −N%). */
export function ProductGallery({ photos, name, badge }: { photos: Photo[]; name: string; badge?: React.ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const edges = useScrollEdges(thumbs);
  const many = photos.length > 1;

  // The photo shown is the one the row has stopped at, whether by a swipe, an arrow or a thumbnail.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => setIndex(Math.round(el.scrollLeft / Math.max(el.clientWidth, 1)));
    el.addEventListener("scroll", update, { passive: true });

    return () => el.removeEventListener("scroll", update);
  }, []);

  // Keep the chosen thumbnail in sight: the row only, never the page (scrollIntoView would move the page too).
  useEffect(() => {
    const row = thumbs.current;
    const thumb = row?.children[index] as HTMLElement | undefined;
    if (!row || !thumb) return;
    const left = thumb.offsetLeft;
    const right = left + thumb.offsetWidth;
    if (left < row.scrollLeft + 8) row.scrollTo({ left: left - 40, behavior: "smooth" });
    else if (right > row.scrollLeft + row.clientWidth - 8) row.scrollTo({ left: right - row.clientWidth + 40, behavior: "smooth" });
  }, [index]);

  const go = (i: number) => {
    const el = track.current;
    if (!el) return;
    const next = (i + photos.length) % photos.length;
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };
  const scrollThumbs = (direction: 1 | -1) => thumbs.current?.scrollBy({ left: direction * thumbs.current.clientWidth * 0.7, behavior: "smooth" });

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="group relative aspect-square overflow-hidden rounded-[var(--radius-card)] bg-chip">
        <div ref={track} className="no-scrollbar flex size-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
          {photos.map((p, i) => (
            <div key={p.large} className="relative size-full shrink-0 snap-center">
              <FadeImage
                src={p.large}
                alt={i === 0 ? name : ""}
                fill
                priority={i === 0}
                sizes="(min-width: 768px) 360px, 100vw"
                className="object-cover"
              />
            </div>
          ))}
        </div>
        {many && (
          <>
            <PhotoArrow side="left" onClick={() => go(index - 1)} />
            <PhotoArrow side="right" onClick={() => go(index + 1)} />
            {/* A phone: dots, as in the sample app (the thumbnails are not shown there); wider: "3 / 7". */}
            <span className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center sm:hidden">
              <span className="flex items-center gap-1.5 rounded-full bg-ink/40 px-2.5 py-1.5">
                {photos.map((p, i) => (
                  <span key={p.large} className={cn("h-1.5 rounded-full transition-all", i === index ? "w-4 bg-white" : "w-1.5 bg-white/60")} />
                ))}
              </span>
            </span>
            <span className="pointer-events-none absolute right-3 bottom-3 hidden rounded-full bg-ink/55 px-2 py-0.5 text-xs font-bold text-white tabular-nums sm:block">
              {index + 1} / {photos.length}
            </span>
          </>
        )}
        {badge && <span className="pointer-events-none absolute top-3 left-3">{badge}</span>}
      </div>

      {many && (
        <div className="relative hidden sm:block">
          <div ref={thumbs} className="no-scrollbar flex gap-2 overflow-x-auto py-0.5">
            {photos.map((p, i) => (
              <button
                key={p.thumb}
                type="button"
                onClick={() => go(i)}
                aria-label={`${i + 1}`}
                aria-current={i === index || undefined}
                className={cn(
                  "size-14 shrink-0 overflow-hidden rounded-xl border-2 transition-opacity",
                  i === index ? "border-accent" : "border-transparent opacity-75 hover:opacity-100",
                )}
              >
                <Image src={p.thumb} alt="" width={56} height={56} className="size-full object-cover" />
              </button>
            ))}
          </div>
          {/* Over the edge of the thumbnails, as on the sample site. */}
          {!edges.start && <EdgeArrow side="left" onClick={() => scrollThumbs(-1)} />}
          {!edges.end && <EdgeArrow side="right" onClick={() => scrollThumbs(1)} />}
        </div>
      )}
    </div>
  );
}

/** On the big photo: only with a mouse, on hover. A touch screen swipes the photo and has the thumbnails' arrows — one set of arrows is enough. */
function PhotoArrow({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeftIcon : ChevronRightIcon;

  return (
    <button
      type="button"
      aria-hidden
      tabIndex={-1}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-surface/90 shadow-[0_4px_16px_rgba(35,33,28,0.18)] transition-opacity hover:bg-surface",
        "[@media(hover:hover)]:flex [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100",
        side === "left" ? "left-3" : "right-3",
      )}
    >
      <Icon className="size-5" />
    </button>
  );
}

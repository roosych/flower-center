"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import type { Story } from "@/lib/types";
import { EdgeArrow, useScrollEdges } from "./edge-arrow";

/** How long a slide stays before the next one, as on the sample site. */
const SLIDE_MS = 6000;
const SEEN_KEY = "gl_stories_seen";

/**
 * The stories at the top of the home page (decided 2026-11-27, in place of the promises): a row of tiles, a click
 * opens the story over the page. Slides turn by themselves (bars on top), a tap on the right / left goes forward /
 * back, holding pauses, a swipe sideways changes the story and down closes it. A story seen is remembered in the
 * browser (by its version: an edited story is new again), its tile without the ring.
 */
export function Stories({ stories }: { stories: Story[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const seen = useSeen();
  const row = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(row);
  if (stories.length === 0) return null;
  const scroll = (direction: 1 | -1) => row.current?.scrollBy({ left: direction * row.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <div className="relative -mx-2 -my-2">
      {/* Room around the tiles inside the scrolling row (it clips): the ring and the lift on hover stay in sight. */}
      <div ref={row} className="no-scrollbar flex scroll-px-2 gap-3 overflow-x-auto px-2 pt-3 pb-2">
        {stories.map((story, i) => {
          // Not known until the browser has read what was seen: no ring meanwhile (rather than a ring that blinks off).
          const fresh = seen !== null && seen[story.id] !== story.version;

          return (
            <button
              key={story.id}
              type="button"
              onClick={() => setOpen(i)}
              className={cn(
                "relative h-36 w-[6.75rem] shrink-0 overflow-hidden rounded-2xl sm:rounded-[1.25rem] text-left ring-offset-2 ring-offset-page transition-[transform,box-shadow,opacity] hover:-translate-y-0.5 sm:h-52 sm:w-[9.5rem]",
                fresh ? "ring-2 ring-accent" : seen !== null && "opacity-90",
              )}
              style={{ background: story.background ?? "var(--color-chip)" }}
            >
              {story.cover && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={story.cover} alt="" className="absolute inset-0 size-full object-cover" />
              )}
              <span className={cn("absolute inset-x-0 top-0 p-2.5 sm:p-3", story.cover && "bg-gradient-to-b from-black/55 to-transparent pb-8")}>
                <span
                  className="block font-display text-[15px] leading-[1.1] font-bold sm:text-lg"
                  style={{ color: story.cover ? "#fff" : (story.slides[0]?.text_color ?? undefined) }}
                >
                  {story.title}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {/* More tiles than fit: arrows with a mouse (a finger just swipes the row). */}
      {!edges.start && <EdgeArrow side="left" size="md" fade="from-page" onClick={() => scroll(-1)} className="[@media(hover:none)]:hidden" />}
      {!edges.end && <EdgeArrow side="right" size="md" fade="from-page" onClick={() => scroll(1)} className="[@media(hover:none)]:hidden" />}
      <StoryViewer stories={stories} index={open} onIndex={setOpen} />
    </div>
  );
}

function StoryViewer({ stories, index, onIndex }: { stories: Story[]; index: number | null; onIndex: (index: number | null) => void }) {
  const t = useTranslations("stories");
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  const story = index !== null ? stories[index] : null;

  // A story opened is a story seen.
  useEffect(() => {
    if (story) markSeen(story.id, story.version);
  }, [story]);

  const goStory = (next: number, last = false) => {
    if (next < 0 || next >= stories.length) return onIndex(null);
    onIndex(next);
    setSlide(last ? stories[next].slides.length - 1 : 0);
  };
  const forward = () => (story && slide < story.slides.length - 1 ? setSlide(slide + 1) : goStory((index ?? 0) + 1));
  const back = () => (slide > 0 ? setSlide(slide - 1) : index ? goStory(index - 1, true) : setSlide(0));

  useEffect(() => {
    if (index === null) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") forward();
      if (event.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", key);

    return () => window.removeEventListener("keydown", key);
  });

  const current = story?.slides[Math.min(slide, story.slides.length - 1)];

  return (
    <Dialog.Root
      open={index !== null}
      onOpenChange={(open) => {
        if (!open) onIndex(null);
      }}
      onOpenChangeComplete={(open) => {
        if (!open) setSlide(0);
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center sm:p-6">
          <Dialog.Popup className="relative flex h-full w-full items-center justify-center outline-none transition-[opacity,scale] duration-200 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            <Dialog.Title className="sr-only">{story?.title}</Dialog.Title>
            {story && current && (
              // The slide with the buttons around it (close, previous / next story) on a wide screen.
              <div className="relative h-full w-full sm:aspect-[9/16] sm:h-[min(100%,52rem)] sm:w-auto">
                {index! > 0 && (
                  <SideArrow label={t("previous")} onClick={() => goStory(index! - 1)}>
                    <ChevronLeftIcon className="size-6" />
                  </SideArrow>
                )}

                <div
                  className="relative flex size-full touch-none flex-col overflow-hidden select-none sm:rounded-[2rem]"
                  style={{ background: current.background, color: current.text_color }}
                  onPointerDown={(event) => {
                    if ((event.target as HTMLElement).closest("a,button")) return;
                    press.current = { x: event.clientX, y: event.clientY, at: Date.now() };
                    setPaused(true);
                  }}
                  onPointerUp={(event) => {
                    const start = press.current;
                    press.current = null;
                    setPaused(false);
                    if (!start) return;
                    const dx = event.clientX - start.x;
                    const dy = event.clientY - start.y;
                    if (dy > 80 && Math.abs(dy) > Math.abs(dx)) return onIndex(null);
                    if (Math.abs(dx) > 60) return goStory(index! + (dx < 0 ? 1 : -1));
                    // A short press is a tap: the left third goes back, the rest forward. A long one only paused.
                    if (Date.now() - start.at < 250) {
                      const box = event.currentTarget.getBoundingClientRect();
                      if (event.clientX - box.left < box.width / 3) back();
                      else forward();
                    }
                  }}
                  onPointerCancel={() => {
                    press.current = null;
                    setPaused(false);
                  }}
                >
                  {/* Every photo of the story is in the page, so the next one is already loaded when it comes. */}
                  {story.slides.map((s, i) =>
                    s.photo && !(s.title || s.text) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={s.id} src={s.photo} alt="" draggable={false} className={cn("absolute inset-0 size-full object-cover", i !== slide && "invisible")} />
                    ) : null,
                  )}

                  <div className={cn("relative z-10 flex gap-1 px-3 pt-3", current.photo && !(current.title || current.text) && "drop-shadow-[0_1px_2px_rgb(0_0_0/0.45)]")}>
                    {story.slides.map((s, i) => (
                      <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-black/15" style={{ background: current.text_color === "#FFFFFF" ? "rgb(255 255 255 / 0.35)" : undefined }}>
                        <span
                          key={`${story.id}-${slide}`}
                          className={cn("block h-full rounded-full", i < slide && "w-full", i > slide && "w-0", i === slide && "animate-[story-bar_linear_forwards]")}
                          style={{
                            background: current.text_color,
                            animationDuration: `${SLIDE_MS}ms`,
                            animationPlayState: paused ? "paused" : "running",
                          }}
                          onAnimationEnd={i === slide ? forward : undefined}
                        />
                      </span>
                    ))}
                  </div>

                  {(current.title || current.text) && (
                    <div className="relative z-10 flex flex-col gap-3 px-7 pt-10 pb-5 sm:px-9">
                      {current.title && <p className="font-display text-[2rem] leading-[1.02] font-bold tracking-tight sm:text-[2.4rem]">{current.title}</p>}
                      {current.text && <p className="text-lg leading-snug whitespace-pre-line opacity-90">{current.text}</p>}
                    </div>
                  )}
                  {current.photo && (current.title || current.text) && (
                    <div className="relative z-10 mx-5 mb-4 min-h-0 flex-1 overflow-hidden rounded-[1.5rem] sm:mx-7">
                      {story.slides.map((s, i) =>
                        s.photo && (s.title || s.text) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={s.id} src={s.photo} alt="" draggable={false} className={cn("absolute inset-0 size-full object-cover", i !== slide && "invisible")} />
                        ) : null,
                      )}
                    </div>
                  )}
                  {!(current.photo && (current.title || current.text)) && <div className="flex-1" />}

                  {current.button && (
                    <div className="relative z-10 px-4 pb-4">
                      <Link
                        href={current.button.url}
                        onClick={() => onIndex(null)}
                        className="flex h-13 items-center justify-center rounded-2xl bg-[#211414] text-base font-bold text-white hover:bg-black"
                      >
                        {current.button.text}
                      </Link>
                    </div>
                  )}

                  <Dialog.Close
                    aria-label={t("close")}
                    className="absolute top-6 right-3 z-20 flex size-10 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-sm sm:hidden"
                  >
                    <XIcon className="size-5" />
                  </Dialog.Close>
                </div>

                {index! < stories.length - 1 && (
                  <SideArrow label={t("next")} onClick={() => goStory(index! + 1)} right>
                    <ChevronRightIcon className="size-6" />
                  </SideArrow>
                )}
                <Dialog.Close
                  aria-label={t("close")}
                  className="absolute top-0 -right-16 hidden size-12 items-center justify-center rounded-full bg-surface text-ink shadow-lg hover:scale-105 sm:flex"
                >
                  <XIcon className="size-6" />
                </Dialog.Close>
              </div>
            )}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** To the previous / next story, beside the slide on a wide screen (on a phone: a swipe). */
function SideArrow({ label, onClick, right, children }: { label: string; onClick: () => void; right?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 hidden size-12 -translate-y-1/2 items-center justify-center rounded-full bg-surface/90 text-ink shadow-lg hover:bg-surface md:flex",
        right ? "-right-20" : "-left-20",
      )}
    >
      {children}
    </button>
  );
}

/** Which stories this browser has opened, as {id: version}; null on the server and in the first render (not known yet). */
function useSeen(): Record<number, number> | null {
  const raw = useSyncExternalStore(subscribeSeen, readSeen, () => null);

  return useMemo(() => {
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as Record<number, number>;
    } catch {
      return {};
    }
  }, [raw]);
}

const listeners = new Set<() => void>();

function subscribeSeen(listener: () => void) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

function readSeen(): string {
  try {
    return localStorage.getItem(SEEN_KEY) ?? "{}";
  } catch {
    return "{}";
  }
}

function markSeen(id: number, version: number) {
  try {
    const seen = JSON.parse(readSeen()) as Record<number, number>;
    if (seen[id] === version) return;
    localStorage.setItem(SEEN_KEY, JSON.stringify({ ...seen, [id]: version }));
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
}

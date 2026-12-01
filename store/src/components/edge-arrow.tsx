"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/** Whether a sideways-scrolling row can go further left / right (both false while it fits). */
export function useScrollEdges(ref: React.RefObject<HTMLElement | null>) {
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);

    return () => {
      el.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [ref]);

  return edges;
}

/**
 * A round arrow over the edge of a row that goes on past it; a faded edge says there is more. `fade` is the colour
 * the row sits on (a Tailwind `from-*` class).
 */
export function EdgeArrow({
  side,
  onClick,
  fade = "from-surface",
  size = "sm",
  className,
}: {
  side: "left" | "right";
  onClick: () => void;
  fade?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const Icon = side === "left" ? ChevronLeftIcon : ChevronRightIcon;

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-y-0 flex items-center from-40% to-transparent",
        size === "md" ? "w-20" : "w-14",
        fade,
        side === "left" ? "left-0 justify-start bg-gradient-to-r" : "right-0 justify-end bg-gradient-to-l",
        className,
      )}
    >
      <button
        type="button"
        aria-hidden
        tabIndex={-1}
        onClick={onClick}
        className={cn(
          "pointer-events-auto flex items-center justify-center rounded-full bg-surface shadow-[0_4px_16px_rgba(35,33,28,0.18)] hover:scale-105",
          size === "md" ? "size-11" : "size-9",
        )}
      >
        <Icon className={size === "md" ? "size-5" : "size-4"} />
      </button>
    </div>
  );
}

"use client";

import { textOn } from "@/lib/colors";
import { cn } from "@/lib/utils";

/**
 * A slide as the site shows it (store/src/components/stories.tsx): the background colour, the title and text on
 * top, the photo below them (or the whole slide when there are no words), the button at the bottom.
 */
export function SlidePreview({
  background,
  title,
  text,
  photo,
  button,
  className,
}: {
  background: string;
  title?: string;
  text?: string;
  photo?: string | null;
  button?: string;
  className?: string;
}) {
  const ink = textOn(background);
  const words = Boolean(title || text);

  return (
    <div className={cn("relative flex aspect-[9/16] flex-col overflow-hidden rounded-xl", className)} style={{ background, color: ink }}>
      {photo && !words && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" className="absolute inset-0 size-full object-cover" />
      )}
      {words && (
        <div className="flex flex-col gap-[0.4em] px-[8%] pt-[14%] pb-[5%]">
          {title && <p className="text-[1.6em] leading-[1.05] font-extrabold tracking-tight">{title}</p>}
          {text && <p className="text-[0.95em] leading-snug whitespace-pre-line opacity-90">{text}</p>}
        </div>
      )}
      {photo && words && (
        <div className="relative mx-[6%] mb-[4%] min-h-0 flex-1 overflow-hidden rounded-[1.2em]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" className="absolute inset-0 size-full object-cover" />
        </div>
      )}
      {!photo && <div className="flex-1" />}
      {button && (
        <div className="relative px-[4%] pb-[4%]">
          <div className="rounded-[0.8em] bg-[#211414] py-[0.7em] text-center text-[0.85em] font-bold text-white">{button}</div>
        </div>
      )}
    </div>
  );
}

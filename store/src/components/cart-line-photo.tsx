import { SparklesIcon } from "lucide-react";
import Image from "next/image";
import type { CartLine } from "@/lib/cart";
import { cn } from "@/lib/cn";

/**
 * A cart line's picture, filling its box (the box gives the size and the rounding). The mixed bouquet (owner's
 * choice 2026-11-28) is a collage of its flowers — one, two side by side, one beside two, or four in a square — with
 * the "Build a bouquet" sparkle in the corner, so it reads as put together; without any flower photo, the sparkle alone.
 */
export function CartLinePhoto({ line, px, alt = "" }: { line: CartLine; px: number; alt?: string }) {
  if (!line.mix) {
    return line.photo ? <Image src={line.photo} alt={alt} width={px} height={px} className="size-full object-cover" /> : null;
  }

  return <MixCollage photos={line.mix.flowers.map((f) => f.photo)} px={px} alt={alt} />;
}

/** The mixed bouquet's collage from its flowers' photos (the cart, the order page). */
export function MixCollage({ photos: all, px, alt = "" }: { photos: (string | null | undefined)[]; px: number; alt?: string }) {
  const photos = [...new Set(all.filter((p): p is string => Boolean(p)))].slice(0, 4);
  const cell = (src: string, className: string) => (
    <div key={src} className={cn("relative overflow-hidden", className)}>
      <Image src={src} alt="" fill sizes={`${px}px`} className="object-cover" />
    </div>
  );

  return (
    <div className="relative size-full" role={alt ? "img" : undefined} aria-label={alt || undefined}>
      {photos.length === 0 ? (
        <div className="flex size-full items-center justify-center">
          <SparklesIcon className="size-1/2 text-primary" />
        </div>
      ) : photos.length === 1 ? (
        cell(photos[0], "size-full")
      ) : (
        <div className="grid size-full grid-cols-2 grid-rows-2 gap-px bg-surface">
          {photos.length === 2 && photos.map((src) => cell(src, "row-span-2"))}
          {photos.length === 3 && [cell(photos[0], "row-span-2"), cell(photos[1], ""), cell(photos[2], "")]}
          {photos.length === 4 && photos.map((src) => cell(src, ""))}
        </div>
      )}
      {photos.length > 0 && (
        <span className="absolute top-0.5 left-0.5 flex size-5 items-center justify-center rounded-full bg-surface/90 shadow-sm">
          <SparklesIcon className="size-3 text-primary" />
        </span>
      )}
    </div>
  );
}

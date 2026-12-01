"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * A photo that fades in once it has arrived instead of painting in strips. Only a photo still on its way is hidden:
 * one already loaded (the browser's cache, or before the page came alive) shows at once, so nothing that was on
 * screen blinks out.
 */
export function FadeImage({ className, onLoad, alt, ...props }: ImageProps) {
  const [state, setState] = useState<"shown" | "waiting" | "arrived">("shown");

  return (
    <Image
      {...props}
      alt={alt}
      ref={(img) => {
        if (img && !img.complete && state === "shown") setState("waiting");
      }}
      onLoad={(event) => {
        if (state === "waiting") setState("arrived");
        onLoad?.(event);
      }}
      className={cn(className, "transition-[opacity,scale] duration-300 ease-out", state === "waiting" && "opacity-0")}
    />
  );
}

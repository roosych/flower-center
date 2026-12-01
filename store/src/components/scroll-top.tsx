"use client";

import { ArrowUpIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/** "Back to the top": appears once the visitor has scrolled a screen down, on every page. On a phone at the bottom left — the cart button (CartBar) is on the right. */
export function ScrollTop() {
  const t = useTranslations("catalog");
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const onScroll = () => setShown(window.scrollY > window.innerHeight);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <button
      type="button"
      aria-label={t("up")}
      tabIndex={shown ? 0 : -1}
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className={cn(
        "fixed bottom-5 left-4 z-30 flex size-12 sm:right-6 sm:bottom-6 sm:left-auto items-center justify-center rounded-full bg-ink text-white shadow-lg transition-all hover:bg-ink/85 xl:right-[calc(320px+5rem)]",
        shown ? "opacity-100" : "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      <ArrowUpIcon className="size-5" />
    </button>
  );
}

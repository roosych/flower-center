"use client";

import { MinusIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { cart } from "@/lib/cart";
import { cn } from "@/lib/cn";

/**
 * What the "+" turns into once the product is in the cart, as on the sample site: − how many +.
 * Down to zero takes the line out of the cart and the "+" comes back.
 *
 * It takes the place of the "+" under the cursor: the second half of a double click on "+" would land on its own
 * "+" (or "−") and add another one. So it listens only after a moment; quick clicks after that all count.
 */
export function QuantityStepper({ lineKey, quantity, size = "md" }: { lineKey: string; quantity: number; size?: "sm" | "md" | "lg" | "float" }) {
  const t = useTranslations("cart");
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), 400);

    return () => clearTimeout(timer);
  }, []);
  const change = (next: number) => armed && cart.setQuantity(lineKey, next);
  const float = size === "float";
  const button = cn(
    "press flex shrink-0 items-center justify-center",
    float ? "size-8 rounded-full hover:bg-chip" : "rounded-xl hover:bg-chip-hover",
    size === "lg" ? "size-12" : size === "sm" ? "size-9" : float ? "" : "size-10",
  );

  return (
    <div
      className={cn(
        "flex w-full items-center justify-between p-0.5 select-none motion-safe:animate-fade-in",
        // Over a photo (a card on a phone): a white pill with a shadow, the size of the round "+" it replaces.
        float ? "h-9 rounded-full bg-surface shadow-[0_2px_10px_rgba(35,33,28,0.22)]" : "rounded-2xl bg-chip",
        size === "lg" ? "h-14" : size === "sm" ? "h-10" : float ? "" : "h-11",
      )}
    >
      <button type="button" aria-label={t("minus")} onClick={() => change(quantity - 1)} className={button}>
        <MinusIcon className={float ? "size-4" : "size-5"} />
      </button>
      <span aria-live="polite" className={cn("flex-1 overflow-hidden text-center font-bold tabular-nums", size === "lg" ? "text-xl" : size === "sm" ? "text-base" : float ? "text-sm" : "text-lg")}>
        {/* The new count rolls in from below. */}
        <span key={quantity} className="inline-block motion-safe:animate-tick">
          {quantity}
        </span>
      </span>
      <button type="button" aria-label={t("plus")} onClick={() => change(quantity + 1)} className={button}>
        <PlusIcon className={float ? "size-4" : "size-5"} />
      </button>
    </div>
  );
}

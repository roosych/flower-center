"use client";

import { useEffect, useRef, useState } from "react";
import { cart } from "@/lib/cart";
import { cn } from "@/lib/cn";

const LEAVE_MS = 220;

/**
 * A cart line taken out folds away before it is gone, so the lines below slide up instead of jumping.
 * `remove()` is what "−" on the last one and a "remove" button call.
 */
export function useLineRemoval(lineKey: string) {
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const remove = () => {
    if (leaving) return;
    setLeaving(true);
    timer.current = setTimeout(() => cart.setQuantity(lineKey, 0), LEAVE_MS);
  };

  return { leaving, remove };
}

/** The line's frame: slides in when it appears, folds its height to nothing while leaving. */
export function CartRowShell({ leaving, className, children }: { leaving: boolean; className?: string; children: React.ReactNode }) {
  return (
    <li
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-safe:animate-rise-in",
        leaving ? "pointer-events-none grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div className={className}>{children}</div>
      </div>
    </li>
  );
}

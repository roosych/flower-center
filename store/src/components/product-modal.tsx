"use client";

import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

/**
 * A product opened from a list shows over the page, in the middle of the screen (a tall one scrolls from the top; a phone: the whole screen, with room at the bottom for the price bar of ProductDetails); the address is the product's own
 * (shared or reloaded, it opens as a full page). Closing goes back to the list where it was — once the window has
 * slid away (`onOpenChangeComplete`), or the list would jump in under a window still on screen.
 * It rises into place: from a little below on a wide screen, as a sheet from the bottom on a phone.
 */
export function ProductModal({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const t = useTranslations("product");
  const [open, setOpen] = useState(true);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen} onOpenChangeComplete={(isOpen) => !isOpen && router.back()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px] transition-opacity duration-200 data-[ending-style]:opacity-0 motion-safe:animate-fade-in" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex overflow-y-auto overscroll-contain sm:px-8 sm:py-10">
          <Dialog.Popup className="relative flex min-h-full w-full max-w-5xl flex-col gap-6 bg-page pb-24 outline-none transition-[opacity,translate] duration-200 ease-in data-[ending-style]:translate-y-6 data-[ending-style]:opacity-0 motion-safe:animate-sheet-in sm:m-auto sm:min-h-0 sm:rounded-[2rem] sm:pb-0 sm:motion-safe:animate-pop-in">
            <Dialog.Close
              aria-label={t("close")}
              className="press absolute top-4 right-4 z-10 flex size-11 items-center justify-center rounded-full bg-surface shadow-sm hover:bg-chip"
            >
              <XIcon className="size-5" />
            </Dialog.Close>
            {children}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The window's name for screen readers: the product's, set by the page inside the window (the layout has no product). */
export function ProductModalTitle({ children }: { children: string }) {
  return <Dialog.Title className="sr-only">{children}</Dialog.Title>;
}

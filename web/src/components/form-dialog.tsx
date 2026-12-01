"use client";

import type { LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Modal shell for create/edit forms: fixed header and footer, the middle scrolls on small screens. */
export function FormDialog({
  open,
  onClose,
  title,
  description,
  onSubmit,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  onSubmit: () => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-2xl">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <DialogHeader className="border-b p-6 pr-14">
            <DialogTitle className="text-base">{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto p-6">{children}</div>
          <div className="flex items-center justify-between gap-2 border-t bg-muted/40 px-6 py-4">{footer}</div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A titled group of fields laid out in a grid; children can span columns with `sm:col-span-*`. */
export function FormSection({
  title,
  description,
  icon: Icon,
  columns = 2,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  icon?: LucideIcon;
  columns?: 2 | 3;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" />
          </span>
        )}
        <div className="flex flex-col gap-0.5">
          <h3 className="type-section-title">{title}</h3>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      <div className={columns === 3 ? "grid gap-4 sm:grid-cols-3" : "grid gap-4 sm:grid-cols-2"}>{children}</div>
    </section>
  );
}

"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/**
 * Delete confirmation. Uncontrolled it renders its own "Delete" button;
 * pass `open`/`onOpenChange` to open it from elsewhere (e.g. a row menu) without a trigger.
 */
export function ConfirmDelete({
  title,
  description,
  pending,
  onConfirm,
  open: controlledOpen,
  onOpenChange,
  actionLabel,
}: {
  title: string;
  description: string;
  pending: boolean;
  onConfirm: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The verb on both buttons, e.g. "Disconnect". */
  actionLabel?: string;
}) {
  const t = useTranslations("common");
  const action = actionLabel ?? t("delete");
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : ownOpen;
  const setOpen = (next: boolean) => (controlled ? onOpenChange?.(next) : setOwnOpen(next));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!controlled && <DialogTrigger render={<Button type="button" variant="outline" />}>{action}</DialogTrigger>}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("keep")}
          </Button>
          <Button variant="destructive" disabled={pending} onClick={onConfirm}>
            {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

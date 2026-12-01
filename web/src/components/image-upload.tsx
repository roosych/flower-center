"use client";

import { ImagePlusIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
import type { MediaFile } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/**
 * One image: drop or pick a file, see it, replace or remove it. Uploads at once to `endpoint`
 * (multipart, field "image") and hands back what the API answers.
 */
export function ImageUpload<T>({
  image,
  endpoint,
  onUploaded,
  onRemove,
  hint,
  aspect = "aspect-[1200/630]",
  preview = "og",
  side,
  contain,
  className,
}: {
  image: MediaFile | null;
  endpoint: string;
  onUploaded: (response: T) => void;
  onRemove?: () => Promise<void>;
  hint?: React.ReactNode;
  aspect?: string;
  /** The ready size to show, if made. */
  preview?: string;
  /** A small picture with the hint and the buttons beside it (not under it): for a narrow image such as a tile. */
  side?: boolean;
  /** Show the whole picture with a margin (a logo), not cropped to the frame. */
  contain?: boolean;
  className?: string;
}) {
  const t = useTranslations("imageUpload");
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    const body = new FormData();
    body.append("image", file);
    try {
      const response = await fetch(`/api/v1/admin${endpoint}`, { method: "POST", body, headers: { Accept: "application/json" } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new ApiError(response.status, payload.errors?.image?.[0] ?? payload.message ?? t("failed"));
      onUploaded(payload as T);
      toast.success(t("uploaded"));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t("failed"));
    }
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  const src = image ? (image.conversions[preview] ?? image.url) : null;

  return (
    <div className={cn("flex w-full max-w-md gap-2", side ? "max-w-xl flex-row items-start gap-4" : "flex-col", className)}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          upload(event.dataTransfer.files[0]);
        }}
        className={cn(
          "group relative flex w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-muted/40 transition-colors hover:border-primary/40",
          side && "w-28 shrink-0",
          aspect,
          over && "border-primary bg-primary/5",
        )}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className={cn("size-full", contain ? "object-contain p-4" : "object-cover")} />
        ) : (
          <span className="flex flex-col items-center gap-2 p-4 text-center text-sm text-muted-foreground">
            <ImagePlusIcon className="size-6" />
            {t("drop")}
          </span>
        )}
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-background/70">
            <Loader2Icon className="size-6 animate-spin" />
          </span>
        )}
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => upload(event.target.files?.[0])} />
      <div className={cn("flex gap-2", side ? "flex-col items-start" : "items-start justify-between")}>
        {hint && <p className="type-meta">{hint}</p>}
        {image && (
          <div className="flex shrink-0 gap-1">
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
              {t("replace")}
            </Button>
            {onRemove && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                aria-label={t("remove")}
                onClick={async () => {
                  setBusy(true);
                  await onRemove().catch(() => toast.error(t("failed")));
                  setBusy(false);
                }}
              >
                <Trash2Icon />
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

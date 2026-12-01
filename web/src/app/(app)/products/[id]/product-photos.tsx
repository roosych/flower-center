"use client";

import { useMutation } from "@tanstack/react-query";
import { ImagePlusIcon, Loader2Icon, StarIcon, Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api/client";
import type { MediaFile, ProductDetail } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/**
 * The product's photos: drop several at once, drag to reorder (the first is the main one, the second shows
 * on hover in the catalog), remove. Each change is saved at once.
 */
export function ProductPhotos({ product, editable, onChange }: { product: ProductDetail; editable: boolean; onChange: (product: ProductDetail) => void }) {
  const t = useTranslations("productForm");
  const tc = useTranslations("common");
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [over, setOver] = useState(false);
  const photos = product.photos;

  async function upload(files: FileList | File[] | null) {
    const list = Array.from(files ?? []).filter((file) => file.type.startsWith("image/"));
    let latest: ProductDetail | null = null;
    setUploading(list.length);
    for (const file of list) {
      const body = new FormData();
      body.append("image", file);
      const response = await fetch(`/api/v1/admin/products/${product.id}/photos`, { method: "POST", body, headers: { Accept: "application/json" } });
      const payload = await response.json().catch(() => ({}));
      if (response.ok) latest = payload.data;
      else toast.error(`${file.name}: ${payload.errors?.image?.[0] ?? payload.message ?? tc("somethingWrong")}`);
      setUploading((n) => n - 1);
    }
    if (latest) {
      onChange(latest);
      toast.success(t("photosUploaded", { count: list.length }));
    }
    if (input.current) input.current.value = "";
  }

  const reorder = useMutation({
    mutationFn: (ids: number[]) => api(`/products/${product.id}/photos/reorder`, { method: "POST", body: JSON.stringify({ ids }) }),
    onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
  });
  const remove = useMutation({
    mutationFn: (photo: MediaFile) => api(`/products/${product.id}/photos/${photo.id}`, { method: "DELETE" }),
    onSuccess: (_, photo) =>
      onChange({
        ...product,
        photos: photos.filter((p) => p.id !== photo.id),
      }),
    onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
  });

  return (
    <div
      className={cn("flex flex-col gap-3 rounded-xl", over && "ring-2 ring-primary ring-offset-4")}
      onDragOver={(event) => {
        if (!editable || !event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        setOver(false);
        upload(event.dataTransfer.files);
      }}
    >
      <SortableList
        grid
        ids={photos.map((p) => p.id)}
        sortable={editable}
        className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5"
        onMove={(order) => {
          const ids = order.map(Number);
          onChange({ ...product, photos: ids.map((id) => photos.find((p) => p.id === id)!) });
          reorder.mutate(ids);
        }}
      >
        {photos.map((photo, index) => (
          <SortableRow key={photo.id} id={photo.id} sortable={editable} className="group">
            {(handle) => (
              <div className="relative aspect-[4/5] overflow-hidden rounded-lg border bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.conversions.card ?? photo.url} alt="" className="size-full object-cover" />
                {index === 0 && (
                  <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium shadow-xs">
                    <StarIcon className="size-3 fill-current" /> {t("mainPhoto")}
                  </span>
                )}
                {editable && (
                  <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    <span className="rounded-md bg-background/90 shadow-xs">{handle}</span>
                    <Button type="button" size="icon-sm" variant="secondary" aria-label={t("removePhoto")} onClick={() => remove.mutate(photo)}>
                      <Trash2Icon />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </SortableRow>
        ))}
        {editable && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex aspect-[4/5] flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-muted/40 p-2 text-center text-xs text-muted-foreground transition-colors hover:border-primary/40"
          >
            {uploading > 0 ? <Loader2Icon className="size-5 animate-spin" /> : <ImagePlusIcon className="size-5" />}
            {uploading > 0 ? t("uploading", { count: uploading }) : t("addPhotos")}
          </button>
        )}
      </SortableList>
      <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => upload(event.target.files)} />
      <p className="type-meta">{t("photosHint")}</p>
    </div>
  );
}

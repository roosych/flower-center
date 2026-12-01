"use client";

import { useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { api, ApiError } from "@/lib/api/client";

/** Delete confirmation opened from a row menu: calls DELETE on `endpoint`, refreshes the given queries. */
export function DeleteDialog({
  target,
  onClose,
  title,
  description,
  invalidate,
  success,
}: {
  /** API path to delete, e.g. "/drivers/3"; null keeps the dialog closed. */
  target: string | null;
  onClose: () => void;
  title: string;
  description: string;
  invalidate: string[][];
  success: string;
}) {
  const t = useTranslations("common");
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: (endpoint: string) => api(endpoint, { method: "DELETE" }),
    onSuccess: () => {
      toast.success(success);
      invalidate.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : t("somethingWrong")),
  });

  return (
    <ConfirmDelete
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={description}
      pending={remove.isPending}
      onConfirm={() => target && remove.mutate(target)}
    />
  );
}

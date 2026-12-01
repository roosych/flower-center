"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleDashedIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ListEmpty, ListFrame, RowActions } from "@/components/data-list";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import type { FieldErrors } from "@/components/form-fields";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { TranslatableField } from "@/components/translatable-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api/client";
import type { Story } from "@/lib/api/types";
import { date } from "@/lib/format";
import { type ContentLocale, type Translated, pick } from "@/lib/translations";

export const STORIES_KEY = ["stories"] as const;

export function StoriesScreen() {
  return (
    <RequirePermission permission="stories.manage">
      <Stories />
    </RequirePermission>
  );
}

/** Whether the site shows the story today, and if not, why: switched off, not yet, over, no slides. */
export function storyState(story: Story): "shown" | "off" | "soon" | "over" | "empty" {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baku" }).format(new Date());
  if (!story.is_active) return "off";
  if (story.slides_count === 0) return "empty";
  if (story.starts_on && story.starts_on > today) return "soon";
  if (story.ends_on && story.ends_on < today) return "over";

  return "shown";
}

/** The stories on the site's home page, in the order of their tiles. */
function Stories() {
  const t = useTranslations("stories");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const router = useRouter();
  const locale = useLocale() as ContentLocale;
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Story | null>(null);
  const { data } = useQuery({ queryKey: STORIES_KEY, queryFn: async () => (await api<{ data: Story[] }>("/stories")).data });

  const reorder = useMutation({
    mutationFn: (ids: number[]) => api("/stories/reorder", { method: "POST", body: JSON.stringify({ ids }) }),
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
      queryClient.invalidateQueries({ queryKey: STORIES_KEY });
    },
  });

  if (!data) return <PageSkeleton />;
  const add = (
    <Button onClick={() => setAdding(true)}>
      <PlusIcon /> {t("add")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} actions={add} />
      <div className="flex flex-col gap-3">
        <ListFrame>
          {data.length === 0 ? (
            <ListEmpty icon={CircleDashedIcon} title={t("empty")} description={t("emptyText")} action={add} />
          ) : (
            <SortableList
              ids={data.map((s) => s.id)}
              sortable
              onMove={(order) => {
                const ids = order.map(Number);
                queryClient.setQueryData<Story[]>(STORIES_KEY, ids.map((id) => data.find((s) => s.id === id)!));
                reorder.mutate(ids);
              }}
            >
              {data.map((story) => {
                const state = storyState(story);
                const first = story.slides[0];

                return (
                  <SortableRow key={story.id} id={story.id} sortable>
                    {(handle) => (
                      <div className="flex items-center gap-3 px-3 py-2.5">
                        {handle}
                        <Link href={`/stories/${story.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                          {story.cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={story.cover} alt="" className="h-14 w-11 rounded-lg object-cover" />
                          ) : (
                            <span className="h-14 w-11 rounded-lg border" style={{ background: first?.background ?? "#F6F1EC" }} />
                          )}
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate font-medium">{pick(story.title, locale)}</span>
                            <span className="type-meta">
                              {t("slides", { count: story.slides_count })}
                              {(story.starts_on || story.ends_on) && ` · ${t("period", { from: date(story.starts_on), to: date(story.ends_on) })}`}
                            </span>
                          </span>
                        </Link>
                        {state !== "shown" && <Badge variant="neutral">{t(`states.${state}`)}</Badge>}
                        <RowActions
                          actions={[
                            { label: tc("edit"), icon: PencilIcon, onSelect: () => router.push(`/stories/${story.id}`) },
                            { label: tc("delete"), icon: Trash2Icon, onSelect: () => setDeleting(story), destructive: true },
                          ]}
                        />
                      </div>
                    )}
                  </SortableRow>
                );
              })}
            </SortableList>
          )}
        </ListFrame>
        {data.length > 1 && <p className="type-meta">{t("dragHint")}</p>}
      </div>

      {adding && <NewStoryDialog onClose={() => setAdding(false)} />}
      <DeleteDialog
        target={deleting && `/stories/${deleting.id}`}
        onClose={() => setDeleting(null)}
        title={t("deleteTitle", { name: deleting ? pick(deleting.title, locale) : "" })}
        description={t("deleteText")}
        invalidate={[[...STORIES_KEY]]}
        success={t("deleted")}
      />
    </div>
  );
}

/** Just the title: the slides are added on the story's own page, where it opens next. */
function NewStoryDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("stories");
  const tc = useTranslations("common");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState<Translated>({});
  const [errors, setErrors] = useState<FieldErrors>({});

  const save = useMutation({
    mutationFn: () => api<{ data: Story }>("/stories", { method: "POST", body: JSON.stringify({ title }) }),
    onSuccess: ({ data }) => {
      queryClient.invalidateQueries({ queryKey: STORIES_KEY });
      router.push(`/stories/${data.id}`);
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors);
      else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
    },
  });

  return (
    <FormDialog
      open
      onClose={onClose}
      title={t("new")}
      description={t("newHint")}
      onSubmit={() => {
        setErrors({});
        save.mutate();
      }}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {tc("cancel")}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {t("create")}
          </Button>
        </>
      }
    >
      <TranslatableField label={t("storyTitle")} name="title" value={title} onChange={setTitle} errors={errors} required maxLength={40} hint={t("storyTitleHint")} />
    </FormDialog>
  );
}

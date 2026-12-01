"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarRangeIcon, GalleryVerticalIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ColorField } from "@/components/color-field";
import { DateField } from "@/components/date-field";
import { ConfirmDelete } from "@/components/confirm-delete";
import { FormDialog } from "@/components/form-dialog";
import { type FieldErrors, TextField, ToggleList, ToggleRow } from "@/components/form-fields";
import { ImageUpload } from "@/components/image-upload";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SettingsSection } from "@/components/settings-section";
import { SortableList, SortableRow } from "@/components/sortable-list";
import { TranslatableField } from "@/components/translatable-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { ApiError, api } from "@/lib/api/client";
import type { Story, StorySlide } from "@/lib/api/types";
import { type ContentLocale, type Translated, pick } from "@/lib/translations";
import { cn } from "@/lib/utils";
import { SlidePreview } from "../slide-preview";
import { STORIES_KEY, storyState } from "../stories-screen";

const PALETTE = ["#F6F1EC", "#F6E7EC", "#EEF0E2", "#E7EEF6", "#211414"];

export function StoryScreen({ id }: { id: number }) {
  return (
    <RequirePermission permission="stories.manage">
      <StoryEditor id={id} />
    </RequirePermission>
  );
}

function StoryEditor({ id }: { id: number }) {
  const { data } = useQuery({ queryKey: [...STORIES_KEY, id], queryFn: async () => (await api<{ data: Story }>(`/stories/${id}`)).data });
  if (!data) return <PageSkeleton />;

  // Keyed by the saved version: a save elsewhere (a slide) does not throw away what is being typed above.
  return <StoryForm key={data.id} story={data} />;
}

/** One story: its tile's title, when it is shown, and its slides in order (drag to reorder, click to edit). */
function StoryForm({ story }: { story: Story }) {
  const t = useTranslations("stories");
  const tc = useTranslations("common");
  const router = useRouter();
  const queryClient = useQueryClient();
  const locale = useLocale() as ContentLocale;
  const [title, setTitle] = useState<Translated>(story.title);
  const [startsOn, setStartsOn] = useState(story.starts_on ?? "");
  const [endsOn, setEndsOn] = useState(story.ends_on ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [editing, setEditing] = useState<StorySlide | "new" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const key = [...STORIES_KEY, story.id];
  const slides = story.slides;
  const state = storyState(story);
  // Only the title and the days wait for "Save"; the switch and the slides are saved at once.
  const dirty =
    JSON.stringify(title) !== JSON.stringify(story.title) || startsOn !== (story.starts_on ?? "") || endsOn !== (story.ends_on ?? "");

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: key });
    queryClient.invalidateQueries({ queryKey: STORIES_KEY, exact: true });
  };

  const save = useMutation({
    mutationFn: () =>
      api<{ data: Story }>(`/stories/${story.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title, starts_on: startsOn || null, ends_on: endsOn || null }),
      }),
    onSuccess: ({ data }) => {
      toast.success(t("saved"));
      queryClient.setQueryData(key, data);
      queryClient.invalidateQueries({ queryKey: STORIES_KEY, exact: true });
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors);
      else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
    },
  });

  const toggle = useMutation({
    mutationFn: (is_active: boolean) => api<{ data: Story }>(`/stories/${story.id}`, { method: "PATCH", body: JSON.stringify({ is_active }) }),
    onMutate: (is_active) => queryClient.setQueryData<Story>(key, { ...story, is_active }),
    onSuccess: ({ data }) => {
      toast.success(data.is_active ? t("turnedOn") : t("turnedOff"));
      queryClient.invalidateQueries({ queryKey: STORIES_KEY, exact: true });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
      refresh();
    },
  });

  const remove = useMutation({
    mutationFn: () => api(`/stories/${story.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success(t("deleted"));
      queryClient.invalidateQueries({ queryKey: STORIES_KEY });
      router.replace("/stories");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
  });

  const reorder = useMutation({
    mutationFn: (ids: number[]) => api(`/stories/${story.id}/slides/reorder`, { method: "POST", body: JSON.stringify({ ids }) }),
    onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
    onSettled: refresh,
  });

  return (
    <form
      className="mx-auto flex w-full max-w-4xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        setErrors({});
        save.mutate();
      }}
    >
      <PageHeader
        back={{ href: "/stories", label: t("title") }}
        title={pick(story.title, locale) || t("new")}
        meta={state !== "shown" ? <Badge variant="neutral">{t(`states.${state}`)}</Badge> : <Badge>{t("states.shown")}</Badge>}
        actions={
          <>
            <Button type="button" variant="outline" onClick={() => setDeleting(true)}>
              <Trash2Icon /> {tc("delete")}
            </Button>
            <Button type="submit" disabled={save.isPending || !dirty}>
              {save.isPending ? tc("saving") : tc("save")}
            </Button>
          </>
        }
      />

      <SettingsSection icon={CalendarRangeIcon} title={t("main")} description={t("mainHint")}>
        <TranslatableField label={t("storyTitle")} name="title" value={title} onChange={setTitle} errors={errors} required maxLength={40} hint={t("storyTitleHint")} className="sm:col-span-2" />
        <Field className="sm:col-span-2">
          <FieldLabel>{t("cover")}</FieldLabel>
          <ImageUpload<{ data: Story }>
            image={story.cover_image}
            endpoint={`/stories/${story.id}/cover`}
            aspect="aspect-[4/5]"
            preview="tile"
            side
            hint={t("coverHint")}
            onUploaded={({ data }) => {
              queryClient.setQueryData(key, data);
              queryClient.invalidateQueries({ queryKey: STORIES_KEY, exact: true });
            }}
            onRemove={async () => {
              await api(`/stories/${story.id}/cover`, { method: "DELETE" });
              refresh();
            }}
          />
        </Field>
        <DateField label={t("startsOn")} name="starts_on" value={startsOn} onChange={setStartsOn} errors={errors} hint={t("datesHint")} />
        <DateField label={t("endsOn")} name="ends_on" value={endsOn} onChange={setEndsOn} errors={errors} />
        <ToggleList className="sm:col-span-2">
          <ToggleRow id="story_active" label={t("active")} description={t("activeHint")} checked={story.is_active} onChange={(on) => toggle.mutate(on)} />
        </ToggleList>
      </SettingsSection>

      <SettingsSection icon={GalleryVerticalIcon} title={t("slidesTitle")} description={t("slidesHint")} className="sm:grid-cols-1">
        {slides.length > 0 && (
          <SortableList
            grid
            ids={slides.map((s) => s.id)}
            sortable
            className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-5"
            onMove={(order) => {
              const ids = order.map(Number);
              queryClient.setQueryData<Story>(key, { ...story, slides: ids.map((slideId) => slides.find((s) => s.id === slideId)!) });
              reorder.mutate(ids);
            }}
          >
            {slides.map((slide, index) => (
              <SortableRow key={slide.id} id={slide.id} sortable className="rounded-xl">
                {(handle) => (
                  <div className="flex flex-col gap-1.5">
                    <button type="button" onClick={() => setEditing(slide)} className="rounded-xl text-left text-[9px] ring-offset-2 outline-none hover:ring-2 hover:ring-primary/40 focus-visible:ring-2 focus-visible:ring-primary">
                      <SlidePreview
                        background={slide.background}
                        title={pick(slide.title, locale)}
                        text={pick(slide.text, locale)}
                        photo={slide.photo?.conversions.story ?? slide.photo?.url}
                        button={pick(slide.button_text, locale)}
                        className="border"
                      />
                    </button>
                    <div className="flex items-center gap-1">
                      {handle}
                      <span className="type-meta">{t("slideNumber", { number: index + 1 })}</span>
                    </div>
                  </div>
                )}
              </SortableRow>
            ))}
          </SortableList>
        )}
        <Button type="button" variant="outline" className="justify-self-start" onClick={() => setEditing("new")}>
          <PlusIcon /> {t("addSlide")}
        </Button>
        {slides.length === 0 && <p className="type-meta">{t("noSlides")}</p>}
      </SettingsSection>

      {editing && (
        <SlideDialog
          key={editing === "new" ? "new" : editing.id}
          storyId={story.id}
          slide={editing === "new" ? null : editing}
          onChanged={refresh}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDelete
        open={deleting}
        onOpenChange={setDeleting}
        title={t("deleteTitle", { name: pick(story.title, locale) })}
        description={t("deleteText")}
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </form>
  );
}

/**
 * A slide: the fields on the left, the slide as the site shows it on the right. A new slide gets its photo once
 * saved (the photo belongs to the slide); the dialog stays open for it.
 */
function SlideDialog({ storyId, slide, onChanged, onClose }: { storyId: number; slide: StorySlide | null; onChanged: () => void; onClose: () => void }) {
  const t = useTranslations("stories");
  const tc = useTranslations("common");
  const [current, setCurrent] = useState(slide);
  const [locale, setLocale] = useState<ContentLocale>(useLocale() as ContentLocale);
  const [title, setTitle] = useState<Translated>(slide?.title ?? {});
  const [text, setText] = useState<Translated>(slide?.text ?? {});
  const [buttonText, setButtonText] = useState<Translated>(slide?.button_text ?? {});
  const [buttonUrl, setButtonUrl] = useState(slide?.button_url ?? "");
  const [background, setBackground] = useState(slide?.background ?? PALETTE[0]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const endpoint = current ? `/stories/${storyId}/slides/${current.id}` : `/stories/${storyId}/slides`;

  const save = useMutation({
    mutationFn: () =>
      api<{ data: StorySlide }>(endpoint, {
        method: current ? "PATCH" : "POST",
        body: JSON.stringify({ title, text, button_text: buttonText, button_url: buttonUrl.trim() || null, background }),
      }),
    onSuccess: ({ data }) => {
      toast.success(t("slideSaved"));
      onChanged();
      if (current) onClose();
      else setCurrent(data);
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors);
      else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
    },
  });

  const remove = useMutation({
    mutationFn: () => api(endpoint, { method: "DELETE" }),
    onSuccess: () => {
      toast.success(t("slideDeleted"));
      onChanged();
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
  });

  return (
    <FormDialog
      open
      onClose={onClose}
      title={current ? t("editSlide") : t("newSlide")}
      description={t("slideHint")}
      onSubmit={() => {
        setErrors({});
        save.mutate();
      }}
      footer={
        <>
          {current && (
            <Button type="button" variant="ghost" className="mr-auto text-destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
              <Trash2Icon /> {t("deleteSlide")}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose}>
            {tc("cancel")}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? tc("saving") : tc("save")}
          </Button>
        </>
      }
    >
      <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_13rem]">
        <div className="flex flex-col gap-4">
          <Field>
            <FieldLabel>{t("photo")}</FieldLabel>
            {current ? (
              <ImageUpload<{ data: StorySlide }>
                image={current.photo}
                endpoint={`/stories/${storyId}/slides/${current.id}/photo`}
                aspect="aspect-[9/16]"
                preview="tile"
                className="max-w-32"
                hint={t("photoHint")}
                onUploaded={({ data }) => {
                  setCurrent(data);
                  onChanged();
                }}
                onRemove={async () => {
                  await api(`/stories/${storyId}/slides/${current.id}/photo`, { method: "DELETE" });
                  setCurrent({ ...current, photo: null });
                  onChanged();
                }}
              />
            ) : (
              <p className="type-meta rounded-lg border border-dashed p-3">{t("photoAfterSave")}</p>
            )}
          </Field>
          <TranslatableField label={t("slideTitle")} name="title" value={title} onChange={setTitle} errors={errors} maxLength={60} />
          <TranslatableField label={t("slideText")} name="text" value={text} onChange={setText} errors={errors} maxLength={300} multiline rows={4} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TranslatableField label={t("buttonText")} name="button_text" value={buttonText} onChange={setButtonText} errors={errors} maxLength={30} placeholder={t("buttonTextPlaceholder")} />
            <TextField label={t("buttonUrl")} name="button_url" value={buttonUrl} onChange={setButtonUrl} errors={errors} placeholder="/ru/catalog/…" hint={t("buttonUrlHint")} />
          </div>
          <div className="flex flex-col gap-2">
            <ColorField label={t("background")} value={background} onChange={setBackground} hint={t("backgroundHint")} error={errors.background?.[0]} />
            <div className="flex gap-2">
              {PALETTE.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={color}
                  onClick={() => setBackground(color)}
                  className={cn("size-7 rounded-full border", background.toUpperCase() === color && "ring-2 ring-primary ring-offset-2")}
                  style={{ background: color }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 self-start sm:sticky sm:top-0">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">{t("preview")}</span>
            <div className="flex rounded-md border p-0.5 text-[11px] font-semibold uppercase">
              {(["az", "ru"] as const).map((code) => (
                <button key={code} type="button" onClick={() => setLocale(code)} className={cn("rounded px-1.5 py-0.5", code === locale ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
                  {code}
                </button>
              ))}
            </div>
          </div>
          <SlidePreview
            background={background}
            title={pick(title, locale)}
            text={pick(text, locale)}
            photo={current?.photo?.conversions.story ?? current?.photo?.url}
            button={pick(buttonText, locale)}
            className="border text-[11px]"
          />
        </div>
      </div>
    </FormDialog>
  );
}

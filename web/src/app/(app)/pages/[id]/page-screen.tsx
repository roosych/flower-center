"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeIcon, EyeOffIcon, FileTextIcon, TruckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { type FieldErrors, ToggleList, ToggleRow, orNull } from "@/components/form-fields";
import { MarkdownField } from "@/components/markdown-field";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { SettingsSection } from "@/components/settings-section";
import { ShowcaseAddressSection, ShowcaseSeoSections, type ShowcaseDraft } from "@/components/showcase-form";
import { TranslatableField } from "@/components/translatable-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api/client";
import type { SitePage } from "@/lib/api/types";
import { type ContentLocale, type Translated, pick } from "@/lib/translations";
import { PAGES_KEY } from "../pages-screen";

type Draft = Pick<ShowcaseDraft, "name" | "slug" | "is_active" | "seo"> & { body: Translated | null; show_delivery: boolean };

export function PageScreen({ id }: { id: string }) {
  return (
    <RequirePermission permission="pages.manage">
      <PageLoader id={id === "new" ? null : Number(id)} />
    </RequirePermission>
  );
}

function PageLoader({ id }: { id: number | null }) {
  const page = useQuery({
    queryKey: [...PAGES_KEY, id],
    queryFn: async () => (await api<{ data: SitePage }>(`/pages/${id}`)).data,
    enabled: id !== null,
  });
  if (id !== null && !page.data) return <PageSkeleton />;

  return <PageForm key={page.data?.updated_at ?? "new"} page={page.data ?? null} />;
}

function draftOf(page: SitePage | null): Draft {
  return {
    name: page?.name ?? {},
    slug: page?.slug ?? {},
    body: page?.body ?? null,
    show_delivery: page?.show_delivery ?? false,
    // A new page is a draft until the owner switches it on.
    is_active: page?.is_active ?? false,
    seo: {
      title: page?.seo?.title ?? null,
      description: page?.seo?.description ?? null,
      noindex: page?.seo?.noindex ?? false,
      canonical_url: page?.seo?.canonical_url ?? "",
    },
  };
}

/** A text page: title, text with its preview, on the site or not, the delivery block, address and SEO. */
function PageForm({ page }: { page: SitePage | null }) {
  const t = useTranslations("pages");
  const ts = useTranslations("showcase");
  const tc = useTranslations("common");
  const router = useRouter();
  const queryClient = useQueryClient();
  const locale = useLocale() as ContentLocale;
  const [draft, setDraft] = useState<Draft>(() => draftOf(page));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const change = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const back = { href: "/pages", label: t("title") };

  const save = useMutation({
    mutationFn: () =>
      api<{ data: SitePage }>(page ? `/pages/${page.id}` : "/pages", {
        method: page ? "PATCH" : "POST",
        body: JSON.stringify({ ...draft, seo: { ...draft.seo, canonical_url: orNull(draft.seo.canonical_url) } }),
      }),
    onSuccess: ({ data }) => {
      queryClient.invalidateQueries({ queryKey: PAGES_KEY, exact: true });
      queryClient.setQueryData([...PAGES_KEY, data.id], data);
      if (page) toast.success(ts("saved"));
      else {
        toast.success(t("created"));
        router.replace(`/pages/${data.id}`);
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) {
        setErrors(error.errors);
        toast.error(ts("fixErrors"));
      } else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
    },
  });

  const remove = useMutation({
    mutationFn: () => api(`/pages/${page!.id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success(t("deleted"));
      queryClient.invalidateQueries({ queryKey: PAGES_KEY });
      router.replace(back.href);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
  });

  const submit = (
    <Button type="submit" disabled={save.isPending}>
      {save.isPending ? tc("saving") : page ? tc("save") : ts("create")}
    </Button>
  );

  return (
    <form
      className="mx-auto flex w-full max-w-3xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        setErrors({});
        save.mutate();
      }}
    >
      <PageHeader
        back={back}
        title={page ? pick(page.name, locale) : t("new")}
        meta={page && !page.is_active && <Badge variant="neutral">{t("draft")}</Badge>}
        actions={
          <>
            {page?.is_active && (
              <Button variant="outline" nativeButton={false} render={<a href={page.urls[locale]} target="_blank" rel="noreferrer" />}>
                <EyeIcon /> {t("openOnSite")}
              </Button>
            )}
            {submit}
          </>
        }
      />

      <SettingsSection icon={FileTextIcon} title={t("main")} description={t("mainHint")} className="sm:grid-cols-1">
        <TranslatableField label={t("name")} name="name" value={draft.name} onChange={(name) => change({ name })} errors={errors} required maxLength={100} />
        <MarkdownField label={t("body")} name="body" value={draft.body} onChange={(body) => change({ body })} errors={errors} maxLength={30000} hint={t("bodyHint")} />
        <ToggleList>
          <ToggleRow
            id="is_active"
            icon={draft.is_active ? EyeIcon : EyeOffIcon}
            label={t("active")}
            description={t("activeHint")}
            checked={draft.is_active}
            onChange={(is_active) => change({ is_active })}
          />
          <ToggleRow
            id="show_delivery"
            icon={TruckIcon}
            label={t("showDelivery")}
            description={t("showDeliveryHint")}
            checked={draft.show_delivery}
            onChange={(show_delivery) => change({ show_delivery })}
          />
        </ToggleList>
      </SettingsSection>

      <ShowcaseAddressSection section="info" draft={draft} original={page?.slug} onChange={change} errors={errors} />
      <ShowcaseSeoSections draft={draft} onChange={change} errors={errors} urls={page?.urls} seoText={false} />

      <div className="flex items-center justify-end gap-2">
        {page && (
          <>
            <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
              {tc("delete")}
            </Button>
            <ConfirmDelete
              open={confirmDelete}
              onOpenChange={setConfirmDelete}
              title={t("deleteTitle", { name: pick(page.name, locale) })}
              description={t("deleteText")}
              pending={remove.isPending}
              onConfirm={() => remove.mutate()}
            />
          </>
        )}
        {submit}
      </div>
    </form>
  );
}

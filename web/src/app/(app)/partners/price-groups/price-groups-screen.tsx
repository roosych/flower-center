"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilIcon, PercentIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { ClickableRow, EmptyRow, ListFrame, ListTable, RowActions, SkeletonRows } from "@/components/data-list";
import { FormDialog } from "@/components/form-dialog";
import { type FieldErrors, TextField, ToggleList, ToggleRow, orNull } from "@/components/form-fields";
import { PageHeader } from "@/components/page-header";
import { RequirePermission } from "@/components/require-permission";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { useCan } from "@/hooks/use-can";
import { ApiError, api } from "@/lib/api/client";
import type { PriceGroup } from "@/lib/api/types";
import { PARTNERS_KEY } from "../use-partners";

export const PRICE_GROUPS_KEY = [...PARTNERS_KEY, "price-groups"] as const;

export function PriceGroupsScreen() {
    return (
        <RequirePermission permission="partners.view">
            <PriceGroups />
        </RequirePermission>
    );
}

/** Wholesale price groups: each takes its percent off the retail price for its partners. */
function PriceGroups() {
    const t = useTranslations("partners");
    const tc = useTranslations("common");
    const can = useCan();
    const editable = can("partners.manage");
    const queryClient = useQueryClient();
    const [editing, setEditing] = useState<PriceGroup | "new" | null>(null);
    const [deleting, setDeleting] = useState<PriceGroup | null>(null);
    const { data, isLoading } = useQuery({ queryKey: PRICE_GROUPS_KEY, queryFn: async () => (await api<{ data: PriceGroup[] }>("/price-groups")).data });
    const remove = useMutation({
        mutationFn: (group: PriceGroup) => api(`/price-groups/${group.id}`, { method: "DELETE" }),
        onSuccess: () => {
            toast.success(t("groupDeleted"));
            setDeleting(null);
            queryClient.invalidateQueries({ queryKey: PARTNERS_KEY });
        },
        onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
    });
    const columns = 5;

    return (
        <div className="flex flex-col gap-6">
            <PageHeader
                back={{ href: "/partners", label: t("title") }}
                title={t("priceGroups")}
                description={t("priceGroupsHint")}
                actions={
                    editable && (
                        <Button onClick={() => setEditing("new")}>
                            <PlusIcon /> {t("addGroup")}
                        </Button>
                    )
                }
            />
            <ListFrame>
                <ListTable>
                    <TableHeader>
                        <tr>
                            <TableHead>{t("groupName")}</TableHead>
                            <TableHead className="w-32 text-right">{t("discountPercent")}</TableHead>
                            <TableHead className="w-32 text-right">{t("partnersCount")}</TableHead>
                            <TableHead>{t("note")}</TableHead>
                            <TableHead className="w-12" />
                        </tr>
                    </TableHeader>
                    <TableBody>
                        {isLoading && <SkeletonRows columns={columns} />}
                        {data?.map((group) => (
                            <ClickableRow key={group.id} onOpen={() => editable && setEditing(group)}>
                                <TableCell>
                                    <span className="flex items-center gap-2 font-medium">
                                        {group.name}
                                        {group.is_default && <Badge variant="info">{t("defaultGroup")}</Badge>}
                                    </span>
                                </TableCell>
                                <TableCell className="text-right font-semibold tabular-nums">−{group.discount_percent}%</TableCell>
                                <TableCell className="text-right tabular-nums">{group.partners_count}</TableCell>
                                <TableCell className="text-sm text-muted-foreground">{group.note ?? ""}</TableCell>
                                <TableCell>
                                    {editable && (
                                        <RowActions
                                            actions={[
                                                { label: tc("edit"), icon: PencilIcon, onSelect: () => setEditing(group) },
                                                { label: tc("delete"), icon: Trash2Icon, onSelect: () => setDeleting(group), destructive: true },
                                            ]}
                                        />
                                    )}
                                </TableCell>
                            </ClickableRow>
                        ))}
                        {data && data.length === 0 && <EmptyRow columns={columns} icon={PercentIcon} title={t("noGroups")} description={t("noGroupsText")} />}
                    </TableBody>
                </ListTable>
            </ListFrame>

            {editing && <GroupDialog key={editing === "new" ? "new" : editing.id} group={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
            <ConfirmDelete
                open={deleting !== null}
                onOpenChange={(open) => !open && setDeleting(null)}
                title={t("deleteGroupTitle", { name: deleting?.name ?? "" })}
                description={deleting?.partners_count ? t("deleteGroupInUse", { count: deleting.partners_count }) : t("deleteGroupText")}
                pending={remove.isPending}
                onConfirm={() => deleting && remove.mutate(deleting)}
            />
        </div>
    );
}

function GroupDialog({ group, onClose }: { group: PriceGroup | null; onClose: () => void }) {
    const t = useTranslations("partners");
    const tc = useTranslations("common");
    const queryClient = useQueryClient();
    const [name, setName] = useState(group?.name ?? "");
    const [percent, setPercent] = useState(group ? String(group.discount_percent) : "");
    const [note, setNote] = useState(group?.note ?? "");
    const [isDefault, setIsDefault] = useState(group?.is_default ?? false);
    const [errors, setErrors] = useState<FieldErrors>({});
    const save = useMutation({
        mutationFn: () =>
            api(group ? `/price-groups/${group.id}` : "/price-groups", {
                method: group ? "PATCH" : "POST",
                body: JSON.stringify({ name, discount_percent: percent === "" ? null : Number(percent), note: orNull(note), is_default: isDefault }),
            }),
        onSuccess: () => {
            toast.success(t("groupSaved"));
            queryClient.invalidateQueries({ queryKey: PARTNERS_KEY });
            onClose();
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
            title={group ? t("editGroup") : t("addGroup")}
            description={t("groupHint")}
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
                        {save.isPending ? tc("saving") : tc("save")}
                    </Button>
                </>
            }
        >
            <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                <TextField label={t("groupName")} name="name" value={name} onChange={setName} errors={errors} required maxLength={100} placeholder={t("groupNamePlaceholder")} autoFocus />
                <TextField
                    label={t("discountPercent")}
                    name="discount_percent"
                    value={percent}
                    onChange={(value) => setPercent(value.replace(/\D/g, "").slice(0, 2))}
                    errors={errors}
                    required
                    suffix="%"
                    inputMode="numeric"
                />
                <TextField label={t("note")} name="note" value={note} onChange={setNote} errors={errors} maxLength={255} className="sm:col-span-2" />
                <ToggleList className="sm:col-span-2">
                    <ToggleRow id="is_default" label={t("defaultGroup")} description={t("defaultGroupHint")} checked={isDefault} onChange={setIsDefault} />
                </ToggleList>
            </div>
        </FormDialog>
    );
}

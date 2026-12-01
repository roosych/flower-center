"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SendIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { type FieldErrors, TextField } from "@/components/form-fields";
import { PhoneField } from "@/components/phone-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useCan } from "@/hooks/use-can";
import { useDebounced } from "@/hooks/use-debounced";
import { ApiError, api } from "@/lib/api/client";
import type { MessageChannel, MessageEvent, MessageLogEntry, MessageTemplate } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { CHANNEL_ICONS, MESSAGES_KEY } from "./messages-screen";

type Locale = "az" | "ru";
type Draft = { subject: string; body: string; is_active: boolean };

/**
 * One event's text for one channel, in both languages: the {variables} to put in, what the customer will see (an SMS
 * in Latin letters with its length), switched on or off, and a test send of the saved text.
 */
export function TemplateEditor({
    event,
    channel,
    variables,
    templates,
    onClose,
}: {
    event: MessageEvent;
    channel: MessageChannel;
    variables: string[];
    templates: Record<Locale, MessageTemplate | null>;
    onClose: () => void;
}) {
    const t = useTranslations("messages");
    const tc = useTranslations("common");
    const can = useCan();
    const queryClient = useQueryClient();
    const editable = can("messages.manage");
    const [locale, setLocale] = useState<Locale>("ru");
    const [drafts, setDrafts] = useState<Record<Locale, Draft>>(() => ({
        az: { subject: templates.az?.subject ?? "", body: templates.az?.body ?? "", is_active: templates.az?.is_active ?? true },
        ru: { subject: templates.ru?.subject ?? "", body: templates.ru?.body ?? "", is_active: templates.ru?.is_active ?? true },
    }));
    const [errors, setErrors] = useState<Record<Locale, FieldErrors>>({ az: {}, ru: {} });
    const body = useRef<HTMLTextAreaElement>(null);
    const draft = drafts[locale];
    const mail = channel === "mail";
    const Icon = CHANNEL_ICONS[channel];
    const set = (patch: Partial<Draft>) => setDrafts((d) => ({ ...d, [locale]: { ...d[locale], ...patch } }));

    const insert = (name: string) => {
        const area = body.current;
        const token = `{${name}}`;
        if (!area) return set({ body: draft.body + token });
        const [from, to] = [area.selectionStart, area.selectionEnd];
        set({ body: draft.body.slice(0, from) + token + draft.body.slice(to) });
        requestAnimationFrame(() => {
            area.focus();
            area.setSelectionRange(from + token.length, from + token.length);
        });
    };

    const save = useMutation({
        mutationFn: async () => {
            const failed: Partial<Record<Locale, FieldErrors>> = {};
            for (const l of ["az", "ru"] as const) {
                const d = drafts[l];
                const original = templates[l];
                if (original && original.body === d.body && (original.subject ?? "") === d.subject && original.is_active === d.is_active) continue;
                if (!original && !d.body.trim()) continue;
                try {
                    await api(`/messages/templates/${event}/${channel}/${l}`, {
                        method: "PUT",
                        body: JSON.stringify({ ...(mail ? { subject: d.subject } : {}), body: d.body, is_active: d.is_active }),
                    });
                } catch (error) {
                    if (error instanceof ApiError && Object.keys(error.errors).length) failed[l] = error.errors;
                    else throw error;
                }
            }
            return failed;
        },
        onSuccess: (failed) => {
            setErrors({ az: failed.az ?? {}, ru: failed.ru ?? {} });
            queryClient.invalidateQueries({ queryKey: MESSAGES_KEY });
            const wrong = (Object.keys(failed) as Locale[])[0];
            if (wrong) setLocale(wrong);
            else {
                toast.success(t("saved"));
                onClose();
            }
        },
        onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
    });

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="flex max-h-[92vh] flex-col gap-0 p-0 sm:max-w-4xl">
                <DialogHeader className="border-b p-6 pr-14">
                    <DialogTitle className="flex items-center gap-2 text-base">
                        <Icon className="size-4" /> {t(`events.${event}`)} · {t(`channels.${channel}`)}
                    </DialogTitle>
                    <DialogDescription>{t(`channelHints.${channel}`)}</DialogDescription>
                </DialogHeader>

                <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto p-6 md:grid-cols-[minmax(0,1fr)_18rem]">
                    <fieldset disabled={!editable} className="flex min-w-0 flex-col gap-4">
                        <Tabs value={locale} onValueChange={(next) => setLocale(next as Locale)}>
                            <TabsList>
                                {(["az", "ru"] as const).map((l) => (
                                    <TabsTrigger key={l} value={l} className={cn(Object.keys(errors[l]).length > 0 && "text-destructive")}>
                                        {l.toUpperCase()}
                                    </TabsTrigger>
                                ))}
                            </TabsList>
                        </Tabs>
                        {mail && <TextField label={t("subject")} name="subject" value={draft.subject} onChange={(subject) => set({ subject })} errors={errors[locale]} maxLength={200} />}
                        <Field data-invalid={errors[locale].body ? true : undefined}>
                            <FieldLabel htmlFor="body">{t("body")}</FieldLabel>
                            <Textarea id="body" ref={body} value={draft.body} onChange={(e) => set({ body: e.target.value })} rows={mail ? 12 : 7} className="font-mono text-[13px]" />
                            {errors[locale].body && <FieldError>{errors[locale].body[0]}</FieldError>}
                        </Field>
                        <div className="flex flex-col gap-1.5">
                            <span className="text-sm font-medium">{t("variablesTitle")}</span>
                            <div className="flex flex-wrap gap-1.5">
                                {variables.map((name) => (
                                    <button key={name} type="button" onClick={() => insert(name)} className="rounded-full border bg-card px-2.5 py-1 text-xs hover:bg-muted" title={`{${name}}`}>
                                        {t(`variables.${name as "name"}`)} <span className="font-mono text-muted-foreground">{`{${name}}`}</span>
                                    </button>
                                ))}
                            </div>
                            <p className="type-meta">{t("variablesHint")}</p>
                        </div>
                        <label className="flex items-start gap-3 rounded-lg border p-3">
                            <Switch checked={draft.is_active} onCheckedChange={(is_active) => set({ is_active })} />
                            <span className="flex flex-col">
                                <span className="text-sm font-medium">{t("active")}</span>
                                <span className="type-meta">{t("activeHint")}</span>
                            </span>
                        </label>
                    </fieldset>

                    <div className="flex flex-col gap-4">
                        <Preview event={event} channel={channel} locale={locale} subject={draft.subject} body={draft.body} />
                        {editable && templates[locale] && <TestSend event={event} channel={channel} locale={locale} />}
                    </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t bg-muted/40 px-6 py-4">
                    <Button type="button" variant="ghost" onClick={onClose}>
                        {tc("cancel")}
                    </Button>
                    {editable && (
                        <Button type="button" disabled={save.isPending} onClick={() => save.mutate()}>
                            {save.isPending ? tc("saving") : t("save")}
                        </Button>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}

/** The text with sample values, shaped as the channel shows it. */
function Preview({ event, channel, locale, subject, body }: { event: MessageEvent; channel: MessageChannel; locale: Locale; subject: string; body: string }) {
    const t = useTranslations("messages");
    const request = useDebounced({ event, channel, locale, subject, body }, 400);
    const { data } = useQuery({
        queryKey: [...MESSAGES_KEY, "preview", request],
        queryFn: async () =>
            (await api<{ data: { subject: string | null; body: string; sms: { length: number; parts: number } | null } }>("/messages/preview", { method: "POST", body: JSON.stringify(request) })).data,
        placeholderData: (previous) => previous,
    });

    return (
        <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">
                {t("preview")} <span className="type-meta font-normal">· {t("previewSample")}</span>
            </span>
            <div className={cn("rounded-xl p-3", channel === "whatsapp" ? "bg-[#e7f6e3] dark:bg-emerald-950/40" : "bg-muted")}>
                {data?.subject && <p className="mb-2 border-b pb-2 text-sm font-semibold">{data.subject}</p>}
                <p className="text-sm break-words whitespace-pre-line">{channel === "whatsapp" ? <WhatsAppText text={data?.body ?? ""} /> : data?.body}</p>
            </div>
            {data?.sms && (
                <p className={cn("type-meta", data.sms.parts > 1 && "text-status-warning-foreground")}>
                    {t("smsLatin")} · {t("smsCount", { length: data.sms.length, parts: data.sms.parts })}
                </p>
            )}
        </div>
    );
}

/** *bold* and _italic_ the way WhatsApp shows them. */
function WhatsAppText({ text }: { text: string }) {
    const parts = text.split(/(\*[^*\n]+\*|_[^_\n]+_)/g);
    return (
        <>
            {parts.map((part, i) =>
                /^\*[^*]+\*$/.test(part) ? <strong key={i}>{part.slice(1, -1)}</strong> : /^_[^_]+_$/.test(part) ? <em key={i}>{part.slice(1, -1)}</em> : <span key={i}>{part}</span>,
            )}
        </>
    );
}

/** Sends the saved text now to a phone or an address. */
function TestSend({ event, channel, locale }: { event: MessageEvent; channel: MessageChannel; locale: Locale }) {
    const t = useTranslations("messages");
    const tc = useTranslations("common");
    const queryClient = useQueryClient();
    const [to, setTo] = useState("");
    const [errors, setErrors] = useState<FieldErrors>({});
    const send = useMutation({
        mutationFn: () => api<{ data: MessageLogEntry }>(`/messages/templates/${event}/${channel}/${locale}/test`, { method: "POST", body: JSON.stringify({ to }) }),
        onSuccess: ({ data }) => {
            setErrors({});
            queryClient.invalidateQueries({ queryKey: [...MESSAGES_KEY, "log"] });
            if (data.status === "failed") toast.error(t("testFailed", { error: data.error ?? "" }));
            else toast.success(t("testSent"));
        },
        onError: (error) => {
            if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors);
            else toast.error(error instanceof ApiError ? error.message : tc("somethingWrong"));
        },
    });

    return (
        <div className="flex flex-col gap-2 rounded-lg border p-3">
            <span className="text-sm font-medium">{t("test")}</span>
            {channel === "mail" ? (
                <TextField label={t("testTo.mail")} name="to" type="email" value={to} onChange={setTo} errors={errors} />
            ) : (
                <PhoneField label={t("testTo.phone")} name="to" value={to} onChange={setTo} errors={errors} />
            )}
            <FieldDescription>{t("testHint")}</FieldDescription>
            <Button type="button" variant="outline" size="sm" disabled={!to || send.isPending} onClick={() => send.mutate()}>
                <SendIcon /> {t("send")}
            </Button>
        </div>
    );
}

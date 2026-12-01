"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { InfoIcon, MailIcon, MessageCircleIcon, MessageSquareTextIcon, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton, RequirePermission } from "@/components/require-permission";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/hooks/use-can";
import { useListParams } from "@/hooks/use-list-params";
import { ApiError, api } from "@/lib/api/client";
import type { MessageChannel, MessageEvent, MessageSetup, MessageTemplate } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { MessageLog } from "./message-log";
import { TemplateEditor } from "./template-editor";

export const MESSAGES_KEY = ["messages"] as const;
export const CHANNEL_ICONS: Record<MessageChannel, LucideIcon> = { sms: MessageSquareTextIcon, whatsapp: MessageCircleIcon, mail: MailIcon };
const TABS = ["templates", "channels", "log"] as const;

export function MessagesScreen() {
    return (
        <RequirePermission permission="messages.view">
            <Messages />
        </RequirePermission>
    );
}

/** Messages to customers: the templates (event × channel), the channels switched on, and the log. */
function Messages() {
    const t = useTranslations("messages");
    const { values, set } = useListParams({ tab: "templates", sort: "" });
    const tab = (TABS as readonly string[]).includes(values.tab) ? values.tab : "templates";
    const { data } = useQuery({ queryKey: [...MESSAGES_KEY, "setup"], queryFn: async () => (await api<{ data: MessageSetup }>("/messages/templates")).data });

    return (
        <div className="flex flex-col gap-6">
            <PageHeader title={t("title")} description={t("description")}>
                <Tabs value={tab} onValueChange={(next) => set({ tab: String(next) })}>
                    <TabsList>
                        {TABS.map((key) => (
                            <TabsTrigger key={key} value={key}>
                                {t(`tabs.${key}`)}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            </PageHeader>
            {tab === "log" ? <MessageLog /> : !data ? <PageSkeleton /> : tab === "channels" ? <Channels setup={data} /> : <Templates setup={data} />}
        </div>
    );
}

/** Events down, channels across: each cell shows its two languages; a click opens the editor. */
function Templates({ setup }: { setup: MessageSetup }) {
    const t = useTranslations("messages");
    const tc = useTranslations("common");
    const can = useCan();
    const queryClient = useQueryClient();
    const toggleEvent = useMutation({
        mutationFn: ({ event, enabled }: { event: MessageEvent; enabled: boolean }) => api(`/messages/events/${event}`, { method: "PATCH", body: JSON.stringify({ enabled }) }),
        onSuccess: (_, { event, enabled }) => {
            toast.success(t(enabled ? "eventOnToast" : "eventOffToast", { event: t(`events.${event}`) }));
            queryClient.invalidateQueries({ queryKey: MESSAGES_KEY });
        },
        onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
    });
    const [open, setOpen] = useState<{ event: MessageEvent; channel: MessageChannel } | null>(null);
    const find = (event: MessageEvent, channel: MessageChannel, locale: "az" | "ru") => setup.templates.find((x) => x.event === event && x.channel === channel && x.locale === locale);
    const enabled = (channel: MessageChannel) => setup.channels.find((c) => c.code === channel)?.enabled ?? false;

    return (
        <div className="flex flex-col gap-4">
            <Alert variant="info">
                <InfoIcon />
                <AlertDescription>{t("howSent")}</AlertDescription>
            </Alert>
            <div className="overflow-x-auto rounded-xl border bg-card">
                <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                        <tr>
                            <th className="px-4 py-3 font-medium">{t("event")}</th>
                            {setup.channels.map(({ code }) => {
                                const Icon = CHANNEL_ICONS[code];
                                return (
                                    <th key={code} className="w-1/5 px-4 py-3 font-medium">
                                        <span className="flex items-center gap-1.5">
                                            <Icon className="size-3.5" /> {t(`channels.${code}`)}
                                            {!enabled(code) && <span className="font-normal">· {t("off")}</span>}
                                        </span>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {setup.events.map(({ code: event, enabled: eventOn }) => (
                            <tr key={event} className={cn(!eventOn && "bg-muted/30")}>
                                <td className="px-4 py-3 align-top">
                                    <span className="flex items-start gap-3">
                                        <Switch
                                            checked={eventOn}
                                            disabled={!can("messages.manage") || toggleEvent.isPending}
                                            onCheckedChange={(enabled) => toggleEvent.mutate({ event, enabled })}
                                            aria-label={t(`events.${event}`)}
                                            className="mt-0.5"
                                        />
                                        <span className={cn("flex flex-col", !eventOn && "opacity-60")}>
                                            <span className="font-medium">{t(`events.${event}`)}</span>
                                            <span className="type-meta">{eventOn ? t(`eventHints.${event}`) : t("eventOff")}</span>
                                        </span>
                                    </span>
                                </td>
                                {setup.channels.map(({ code: channel }) => (
                                    <td key={channel} className="px-2 py-2 align-top">
                                        <button
                                            type="button"
                                            onClick={() => setOpen({ event, channel })}
                                            className={cn(
                                                "flex w-full flex-col gap-1.5 rounded-lg border border-transparent p-2 text-left hover:border-border hover:bg-muted/50",
                                                (!enabled(channel) || !eventOn) && "opacity-60",
                                            )}
                                        >
                                            <span className="flex gap-1">
                                                {(["az", "ru"] as const).map((locale) => {
                                                    const x = find(event, channel, locale);
                                                    return (
                                                        <Badge key={locale} variant={x?.is_active ? "success" : "neutral"}>
                                                            {locale.toUpperCase()}
                                                            {!x ? ` · ${t("missing")}` : !x.is_active ? ` · ${t("off")}` : ""}
                                                        </Badge>
                                                    );
                                                })}
                                            </span>
                                            <span className="type-meta line-clamp-2 whitespace-pre-line">
                                                {find(event, channel, "ru")?.subject ?? find(event, channel, "ru")?.body ?? find(event, channel, "az")?.body}
                                            </span>
                                        </button>
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {open && (
                <TemplateEditor
                    key={`${open.event}-${open.channel}`}
                    event={open.event}
                    channel={open.channel}
                    variables={setup.events.find((e) => e.code === open.event)?.variables ?? []}
                    templates={{ az: find(open.event, open.channel, "az") ?? null, ru: find(open.event, open.channel, "ru") ?? null } as Record<"az" | "ru", MessageTemplate | null>}
                    onClose={() => setOpen(null)}
                />
            )}
        </div>
    );
}

/** Each channel on or off, and who sends it (set on the server). */
function Channels({ setup }: { setup: MessageSetup }) {
    const t = useTranslations("messages");
    const tc = useTranslations("common");
    const can = useCan();
    const queryClient = useQueryClient();
    const toggle = useMutation({
        mutationFn: ({ channel, on }: { channel: MessageChannel; on: boolean }) => api("/messages/channels", { method: "PATCH", body: JSON.stringify({ [`${channel}_enabled`]: on }) }),
        onSuccess: (_, { on }) => {
            toast.success(on ? t("channelOn") : t("channelOff"));
            queryClient.invalidateQueries({ queryKey: MESSAGES_KEY });
        },
        onError: (error) => toast.error(error instanceof ApiError ? error.message : tc("somethingWrong")),
    });
    const driverLabel = (driver: string) => (["log", "array", "smtp"].includes(driver) ? t(`drivers.${driver as "log"}`) : driver);

    return (
        <div className="flex flex-col gap-4">
            <p className="type-meta">{t("channelsHint")}</p>
            <div className="grid gap-4 md:grid-cols-3">
                {setup.channels.map(({ code, enabled, driver }) => {
                    const Icon = CHANNEL_ICONS[code];
                    return (
                        <Card key={code}>
                            <CardHeader className="flex flex-row items-start justify-between gap-3">
                                <div className="flex flex-col gap-1">
                                    <CardTitle className="type-section-title flex items-center gap-2">
                                        <Icon className="size-4" /> {t(`channels.${code}`)}
                                    </CardTitle>
                                    <CardDescription>{t(`channelHints.${code}`)}</CardDescription>
                                </div>
                                <Switch
                                    checked={enabled}
                                    disabled={!can("messages.manage") || toggle.isPending}
                                    onCheckedChange={(on) => toggle.mutate({ channel: code, on })}
                                    aria-label={t(`channels.${code}`)}
                                />
                            </CardHeader>
                            <CardContent className="flex flex-col gap-2 text-sm">
                                <span className="flex items-center gap-2">
                                    <Badge variant={enabled ? "success" : "neutral"}>{enabled ? t("channelEnabled") : t("channelDisabled")}</Badge>
                                </span>
                                <span className="type-meta">
                                    {t("driver")}: {driverLabel(driver)}
                                </span>
                                {code === "whatsapp" && <span className="type-meta">{t("whatsappNote")}</span>}
                            </CardContent>
                        </Card>
                    );
                })}
            </div>
        </div>
    );
}

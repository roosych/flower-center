"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CopyIcon, KeyRoundIcon, MailIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api/client";
import type { User } from "@/lib/api/types";
import { dateTime } from "@/lib/format";

/** Invited, and the link has run out: a new one is needed (resend or copy — both make it). */
export const inviteExpired = (user: User) =>
  !!user.invitation && (!user.invitation.expires_at || new Date(user.invitation.expires_at).getTime() < Date.now());

/**
 * How a staff member gets into the panel without anyone setting their password: the invitation (again by email, or
 * its link copied to pass on by hand) and, once they have a password, a link to set a new one. Mail goes from the
 * API's queue.
 */
export function useUserAccess() {
  const t = useTranslations("users");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const failed = (error: Error) => toast.error(error instanceof ApiError ? (Object.values(error.errors)[0]?.[0] ?? error.message) : tc("somethingWrong"));

  const resend = useMutation({
    mutationFn: (user: User) => api(`/users/${user.id}/invitation`, { method: "POST" }),
    onSuccess: (_, user) => {
      toast.success(t("inviteResent", { email: user.email }));
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: failed,
  });

  const copy = useMutation({
    mutationFn: (user: User) => api<{ data: { url: string; expires_at: string } }>(`/users/${user.id}/invitation-link`, { method: "POST" }),
    onSuccess: async ({ data }) => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      try {
        await navigator.clipboard.writeText(data.url);
        toast.success(t("inviteCopied", { until: dateTime(data.expires_at) }));
      } catch {
        // Some browsers refuse the clipboard once the click is behind a request: show the link to copy by hand.
        toast.message(t("copyFailed", { url: data.url }), { duration: 60_000 });
      }
    },
    onError: failed,
  });

  const reset = useMutation({
    mutationFn: (user: User) => api(`/users/${user.id}/password-reset`, { method: "POST" }),
    onSuccess: (_, user) => toast.success(t("resetSent", { email: user.email })),
    onError: failed,
  });

  return { resend, copy, reset };
}

/** "Приглашён" / "Приглашение истекло" next to the person's status. */
export function InvitationBadge({ user }: { user: User }) {
  const t = useTranslations("users");
  if (!user.invitation) return null;

  return inviteExpired(user) ? <Badge variant="danger">{t("inviteExpired")}</Badge> : <Badge variant="warning">{t("invited")}</Badge>;
}

/** The "Вход" part of a staff member's card: their invitation, or the password they set themselves. */
export function UserAccessPanel({ user }: { user: User }) {
  const t = useTranslations("users");
  const { resend, copy, reset } = useUserAccess();

  if (!user.is_active) return null;

  if (user.invitation) {
    const expired = inviteExpired(user);

    return (
      <div className="flex flex-col gap-3 rounded-lg border p-3 text-sm sm:col-span-2">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-2 font-medium">
            <InvitationBadge user={user} />
          </span>
          <p className="text-muted-foreground">
            {expired
              ? t("inviteExpiredStatus", { sent: dateTime(user.invitation.sent_at) })
              : t("invitedStatus", { sent: dateTime(user.invitation.sent_at), until: dateTime(user.invitation.expires_at) })}
          </p>
          <p className="type-meta">{t("inviteHint")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={resend.isPending} onClick={() => resend.mutate(user)}>
            <MailIcon data-icon="inline-start" />
            {t("resendInvite")}
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={copy.isPending} onClick={() => copy.mutate(user)}>
            <CopyIcon data-icon="inline-start" />
            {t("copyInvite")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3 text-sm sm:col-span-2">
      <p className="text-muted-foreground">{t("passwordByLink")}</p>
      <div>
        <Button type="button" variant="outline" size="sm" disabled={reset.isPending} onClick={() => reset.mutate(user)}>
          <KeyRoundIcon data-icon="inline-start" />
          {t("sendReset")}
        </Button>
      </div>
    </div>
  );
}

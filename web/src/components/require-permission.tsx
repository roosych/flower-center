"use client";

import { LockIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useCan } from "@/hooks/use-can";
import { useCurrentUser } from "@/hooks/use-current-user";
import type { Permission } from "@/lib/api/types";

/** A page for people with the permission only; others, who came by a bookmark or a link, see why it is closed. */
export function RequirePermission({ permission, children }: { permission: Permission; children: React.ReactNode }) {
  const { data: user } = useCurrentUser();
  const can = useCan();

  if (!user) return <PageSkeleton />;
  if (can(permission)) return <>{children}</>;

  return <NoAccess />;
}

export function NoAccess() {
  const t = useTranslations("access");

  return (
    <Empty className="mt-16">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <LockIcon />
        </EmptyMedia>
        <EmptyTitle>{t("title")}</EmptyTitle>
        <EmptyDescription>{t("hint")}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** The page's outline while the signed-in person (and so what they may see) is loading. */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-9 w-full max-w-xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

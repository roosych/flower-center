"use client";

import { useCurrentUser } from "@/hooks/use-current-user";
import type { Permission } from "@/lib/api/types";

/**
 * What the signed-in person may do, to show only the menus and buttons that will work for them.
 * The API checks the same permissions on every request; this only keeps the panel honest.
 * Nothing is allowed until the user has loaded, so forbidden buttons never flash in.
 */
export function useCan() {
  const { data: user } = useCurrentUser();
  const permissions = user?.permissions ?? [];

  return (permission: Permission) => permissions.includes(permission);
}

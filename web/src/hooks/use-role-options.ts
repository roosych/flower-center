"use client";

import { useQuery } from "@tanstack/react-query";
import { useCan } from "@/hooks/use-can";
import { api, type Paginated } from "@/lib/api/client";
import type { Role } from "@/lib/api/types";

/** Every role, for pickers and filters. Only for people who may see roles; others get no list (and no picker). */
export function useRoleOptions() {
  const can = useCan();

  return useQuery({
    queryKey: ["roles", "options"],
    queryFn: async () => (await api<Paginated<Role>>("/roles?per_page=100&sort=name")).data,
    enabled: can("roles.view"),
    staleTime: 60_000,
  });
}

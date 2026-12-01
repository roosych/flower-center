"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { CurrentUser } from "@/lib/api/types";

export function useCurrentUser() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => (await api<{ data: CurrentUser }>("/me")).data,
    staleTime: 5 * 60_000,
  });
}

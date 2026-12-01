import { useQuery } from "@tanstack/react-query";
import { CircleDotIcon, HashIcon, ListChecksIcon, type LucideIcon } from "lucide-react";
import { api } from "@/lib/api/client";
import type { AttributeType, ProductAttribute } from "@/lib/api/types";

export const ATTRIBUTES_KEY = ["attributes"] as const;

export const ATTRIBUTE_TYPES: { type: AttributeType; icon: LucideIcon }[] = [
  { type: "select", icon: CircleDotIcon },
  { type: "multiselect", icon: ListChecksIcon },
  { type: "number", icon: HashIcon },
];

export function useAttributes() {
  return useQuery({
    queryKey: ATTRIBUTES_KEY,
    queryFn: async () => (await api<{ data: ProductAttribute[] }>("/attributes")).data,
  });
}

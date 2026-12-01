import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Tag, TagType } from "@/lib/api/types";

export const TAGS_KEY = ["tags"] as const;
export const TAG_TYPES = ["occasion", "recipient"] as const satisfies readonly TagType[];
/** The storefront section of each kind: /az/occasion/…, /ru/for/…. */
export const TAG_SECTION: Record<TagType, string> = { occasion: "occasion", recipient: "for" };

/** Every occasion and recipient collection, in order within their kind. */
export function useTags() {
  return useQuery({
    queryKey: TAGS_KEY,
    queryFn: async () => (await api<{ data: Tag[] }>("/tags")).data,
  });
}

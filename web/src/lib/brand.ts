import { API_URL } from "@/lib/api/config";
import type { Brand } from "@/lib/api/types";
import { FALLBACK_NAME } from "@/lib/brand-name";

/**
 * The panel's name and logo for the server (the tab's title): APP_NAME of the API's config, kept 5 minutes.
 * The browser reads the same through `useBrand()`.
 */
export async function getBrand(): Promise<Brand> {
  try {
    const response = await fetch(`${API_URL}/api/v1/admin/brand`, { headers: { Accept: "application/json" }, next: { revalidate: 300 } });
    if (response.ok) return (await response.json()).data as Brand;
  } catch {
    // The API is down: the panel still opens, with the name it ships with.
  }

  return { name: FALLBACK_NAME, logo: null };
}

import type { PartnerStatus, PartnerType } from "@/lib/api/types";

export const PARTNERS_KEY = ["partners"] as const;
export const PARTNER_TYPES: PartnerType[] = ["shop", "wholesaler", "florist", "hotel", "events", "other"];
export const PARTNER_TONE: Record<PartnerStatus, "warning" | "success" | "danger"> = { pending: "warning", active: "success", blocked: "danger" };

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { DeliveryClosure, DeliverySlot, DeliveryZone } from "@/lib/api/types";

export const ZONES_KEY = ["delivery", "zones"] as const;
export const SLOTS_KEY = ["delivery", "slots"] as const;
export const CLOSURES_KEY = ["delivery", "closures"] as const;

export const useZones = () => useQuery({ queryKey: ZONES_KEY, queryFn: async () => (await api<{ data: DeliveryZone[] }>("/delivery/zones")).data });
export const useSlots = () => useQuery({ queryKey: SLOTS_KEY, queryFn: async () => (await api<{ data: DeliverySlot[] }>("/delivery/slots")).data });
export const useClosures = () => useQuery({ queryKey: CLOSURES_KEY, queryFn: async () => (await api<{ data: DeliveryClosure[] }>("/delivery/closures")).data });

/** Lead times offered for a zone, in minutes. */
export const LEAD_TIMES = [0, 30, 60, 90, 120, 180, 240, 360, 720, 1440];

/** Delivery window bounds every 30 minutes, plus the end of the day. */
export const TIMES = [...Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`), "23:59"];

export const ZONE_COLORS = ["#E8336B", "#F97316", "#EAB308", "#22C55E", "#14B8A6", "#3B82F6", "#8B5CF6", "#64748B"];

import type { LngLat } from "@/lib/api/types";

/** Where the map opens without zones: Baku. */
export const BAKU: LngLat = [49.8671, 40.4093];

const EARTH = 6371008.8;
const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** The point `meters` away from `from` in direction `bearing` (degrees from north). */
export function destination([lng, lat]: LngLat, meters: number, bearing: number): LngLat {
  const d = meters / EARTH;
  const b = rad(bearing);
  const φ1 = rad(lat);
  const λ1 = rad(lng);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(d) + Math.cos(φ1) * Math.sin(d) * Math.cos(b));
  const λ2 = λ1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(φ1), Math.cos(d) - Math.sin(φ1) * Math.sin(φ2));
  return [deg(λ2), deg(φ2)];
}

/** Metres between two points on the earth. */
export function distance([lng1, lat1]: LngLat, [lng2, lat2]: LngLat): number {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.sqrt(a));
}

/** A circle as a closed GeoJSON ring (the API stores circles the same way). */
export function circleRing(center: LngLat, meters: number, steps = 64): LngLat[] {
  const ring = Array.from({ length: steps }, (_, i) => destination(center, meters, (i * 360) / steps));
  return [...ring, ring[0]];
}

/** A ring closed for GeoJSON (first point repeated at the end). */
export function closeRing(points: LngLat[]): LngLat[] {
  if (points.length === 0) return points;
  const [first] = points;
  const last = points[points.length - 1];
  return first[0] === last[0] && first[1] === last[1] ? points : [...points, first];
}

/** [[west, south], [east, north]] around every point. */
export function bounds(points: LngLat[]): [LngLat, LngLat] | null {
  if (points.length === 0) return null;
  const lngs = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

/** "5 км", "800 м". */
export function formatDistance(meters: number, units: { km: string; m: string }): string {
  return meters >= 1000 ? `${(meters / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} ${units.km}` : `${Math.round(meters)} ${units.m}`;
}

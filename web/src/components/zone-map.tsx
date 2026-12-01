"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MapLibre, Marker, StyleSpecification } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import type { LngLat } from "@/lib/api/types";
import { BAKU, bounds, circleRing, closeRing, destination, distance } from "@/lib/geo";
import { cn } from "@/lib/utils";

/** A zone drawn on the map; `ring` is its outline. */
export type MapZone = { id: number; color: string; ring: LngLat[]; label?: string; muted?: boolean };

/** The shape being edited: a circle (centre + radius) or a polygon (its points, open). */
export type ZoneDrawing =
  | { shape: "circle"; center: LngLat | null; radius: number; color: string }
  | { shape: "polygon"; points: LngLat[]; color: string };

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

/**
 * The basemap: Mapbox when a token is set (NEXT_PUBLIC_MAPBOX_TOKEN), else OpenFreeMap's free vector style.
 * Both are light, so zones stand out.
 */
const STYLE: string | StyleSpecification = TOKEN
  ? {
      version: 8,
      // Zone names are drawn with OpenFreeMap's fonts in either case.
      glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      sources: {
        mapbox: {
          type: "raster",
          tiles: [`https://api.mapbox.com/styles/v1/mapbox/light-v11/tiles/512/{z}/{x}/{y}@2x?access_token=${TOKEN}`],
          tileSize: 512,
          attribution: "© Mapbox © OpenStreetMap",
        },
      },
      layers: [{ id: "mapbox", type: "raster", source: "mapbox" }],
    }
  : "https://tiles.openfreemap.org/styles/positron";

const EMPTY = { type: "FeatureCollection" as const, features: [] };

/**
 * Delivery zones on a map. Without `drawing` it only shows them (`onZoneClick` picks one). With `drawing`
 * it edits that shape: for a circle, a click sets the centre, the centre and the edge handle are dragged;
 * for a polygon, a click adds a point, points are dragged, a double click on a point removes it.
 */
export function ZoneMap({
  zones,
  drawing,
  onDrawingChange,
  onZoneClick,
  className,
}: {
  zones: MapZone[];
  drawing?: ZoneDrawing | null;
  onDrawingChange?: (drawing: ZoneDrawing) => void;
  onZoneClick?: (id: number) => void;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const markers = useRef<Marker[]>([]);
  const lib = useRef<typeof import("maplibre-gl") | null>(null);
  const [ready, setReady] = useState(false);
  // The handlers below are set once; they read the latest props through these.
  const latest = useRef({ drawing, onDrawingChange, onZoneClick });
  useEffect(() => {
    latest.current = { drawing, onDrawingChange, onZoneClick };
  });

  useEffect(() => {
    let cancelled = false;
    import("maplibre-gl").then((maplibre) => {
      if (cancelled || !container.current) return;
      // MapLibre 6 runs its worker from a separate file; Turbopack serves it from this URL.
      maplibre.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
      lib.current = maplibre;
      const instance = new maplibre.Map({ container: container.current, style: STYLE, center: BAKU, zoom: 10, attributionControl: { compact: true } });
      instance.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      instance.doubleClickZoom.disable();
      instance.on("load", () => {
        instance.addSource("zones", { type: "geojson", data: EMPTY });
        instance.addLayer({ id: "zones-fill", type: "fill", source: "zones", paint: { "fill-color": ["get", "color"], "fill-opacity": ["case", ["get", "muted"], 0.08, 0.22] } });
        instance.addLayer({ id: "zones-line", type: "line", source: "zones", paint: { "line-color": ["get", "color"], "line-width": 2, "line-opacity": ["case", ["get", "muted"], 0.4, 0.9] } });
        instance.addLayer({ id: "zones-label", type: "symbol", source: "zones", layout: { "text-field": ["get", "label"], "text-size": 12, "text-font": ["Noto Sans Regular"] }, paint: { "text-color": "#333", "text-halo-color": "#fff", "text-halo-width": 1.5 } });
        instance.addSource("drawing", { type: "geojson", data: EMPTY });
        instance.addLayer({ id: "drawing-fill", type: "fill", source: "drawing", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.28 } });
        instance.addLayer({ id: "drawing-line", type: "line", source: "drawing", paint: { "line-color": ["get", "color"], "line-width": 2.5, "line-dasharray": [2, 1] } });
        setReady(true);
      });
      instance.on("click", (event) => {
        const { drawing: current, onDrawingChange: change, onZoneClick: pick } = latest.current;
        const point: LngLat = [event.lngLat.lng, event.lngLat.lat];
        if (current && change) {
          if (current.shape === "circle") change({ ...current, center: point });
          else change({ ...current, points: [...current.points, point] });
          return;
        }
        const hit = instance.queryRenderedFeatures(event.point, { layers: ["zones-fill"] })[0];
        if (hit && pick) pick(Number(hit.properties.id));
      });
      instance.on("mousemove", "zones-fill", () => {
        if (latest.current.onZoneClick && !latest.current.drawing) instance.getCanvas().style.cursor = "pointer";
      });
      instance.on("mouseleave", "zones-fill", () => (instance.getCanvas().style.cursor = ""));
      map.current = instance;
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // The zones.
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    (instance.getSource("zones") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: zones.map((zone) => ({
        type: "Feature",
        properties: { id: zone.id, color: zone.color, label: zone.label ?? "", muted: !!zone.muted },
        geometry: { type: "Polygon", coordinates: [closeRing(zone.ring)] },
      })),
    });
  }, [ready, zones]);

  // The shape being drawn, with its handles.
  useEffect(() => {
    const instance = map.current;
    const maplibre = lib.current;
    if (!ready || !instance || !maplibre) return;
    instance.getCanvas().style.cursor = drawing ? "crosshair" : "";
    const ring = drawingRing(drawing);
    (instance.getSource("drawing") as GeoJSONSource).setData(
      ring.length >= 3 ? { type: "Feature", properties: { color: drawing!.color }, geometry: { type: "Polygon", coordinates: [closeRing(ring)] } } : EMPTY,
    );

    markers.current.forEach((m) => m.remove());
    markers.current = [];
    if (!drawing || !onDrawingChange) return;
    const handle = (point: LngLat, kind: "center" | "edge" | "vertex", onMove: (to: LngLat) => void, onRemove?: () => void) => {
      const element = document.createElement("div");
      element.className = cn(
        "rounded-full border-2 border-white shadow-md",
        kind === "center" ? "size-4" : kind === "edge" ? "size-3.5 cursor-ew-resize" : "size-3 cursor-move",
      );
      element.style.background = kind === "edge" ? "#fff" : drawing.color;
      if (kind === "edge") element.style.borderColor = drawing.color;
      if (onRemove) element.addEventListener("dblclick", (e) => { e.stopPropagation(); onRemove(); });
      element.addEventListener("click", (e) => e.stopPropagation());
      const marker = new maplibre.Marker({ element, draggable: true }).setLngLat(point).addTo(instance);
      marker.on("dragend", () => onMove([marker.getLngLat().lng, marker.getLngLat().lat]));
      markers.current.push(marker);
    };

    if (drawing.shape === "circle" && drawing.center) {
      const center = drawing.center;
      handle(center, "center", (to) => onDrawingChange({ ...drawing, center: to }));
      handle(destination(center, drawing.radius, 90), "edge", (to) => onDrawingChange({ ...drawing, radius: Math.max(100, Math.round(distance(center, to) / 50) * 50) }));
    }
    if (drawing.shape === "polygon") {
      drawing.points.forEach((point, index) =>
        handle(
          point,
          "vertex",
          (to) => onDrawingChange({ ...drawing, points: drawing.points.map((p, i) => (i === index ? to : p)) }),
          () => onDrawingChange({ ...drawing, points: drawing.points.filter((_, i) => i !== index) }),
        ),
      );
    }
  }, [ready, drawing, onDrawingChange]);

  // Fit the view once, to the shape being edited or to all zones.
  const fitted = useRef(false);
  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance || fitted.current) return;
    const points = drawing ? drawingRing(drawing) : zones.flatMap((z) => z.ring);
    const box = bounds(points);
    if (box) instance.fitBounds(box, { padding: 48, duration: 0, maxZoom: 14 });
    fitted.current = true;
  }, [ready, drawing, zones]);

  return <div ref={container} className={cn("relative overflow-hidden rounded-xl border bg-muted", className)} />;
}

function drawingRing(drawing: ZoneDrawing | null | undefined): LngLat[] {
  if (!drawing) return [];
  if (drawing.shape === "circle") return drawing.center ? circleRing(drawing.center, drawing.radius) : [];
  return drawing.points;
}

/** A zone's outline from the API (its stored polygon). */
export function zoneRing(geometry: { coordinates: LngLat[][] } | null): LngLat[] {
  return geometry?.coordinates[0] ?? [];
}

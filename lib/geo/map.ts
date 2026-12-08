import "server-only";
import { geoContains, geoNaturalEarth1 } from "d3-geo";
import { feature } from "topojson-client";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { Topology, GeometryCollection } from "topojson-specification";
import land110 from "world-atlas/land-110m.json";

export const MAP_W = 800;
export const MAP_H = 410;

const topology = land110 as unknown as Topology<{ land: GeometryCollection }>;
const land = feature(topology, topology.objects.land) as unknown as FeatureCollection<Polygon | MultiPolygon>;

export const projection = geoNaturalEarth1().fitExtent(
  [
    [6, 6],
    [MAP_W - 6, MAP_H - 6],
  ],
  { type: "Sphere" },
);

let dotsCache: [number, number][] | null = null;

/** Dotted world map: a lat/lng grid kept where it falls on land (Natural Earth 110m). */
export function landDots(step = 2.6): [number, number][] {
  if (dotsCache) return dotsCache;
  const dots: [number, number][] = [];
  for (let lat = -56; lat <= 78; lat += step) {
    for (let lng = -180; lng < 180; lng += step * 0.9) {
      if (land.features.some((f) => geoContains(f, [lng, lat]))) {
        const p = projection([lng, lat]);
        if (p) dots.push([Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
      }
    }
  }
  dotsCache = dots;
  return dots;
}

export function project(lat: number, lng: number): [number, number] {
  const p = projection([lng, lat]) ?? [0, 0];
  return [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
}

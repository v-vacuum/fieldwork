import type { Location } from "../../../shared/api.ts";
import { findCity } from "./cities.ts";

export type Point = { lat: number; lng: number };
export type Place = Point & { approximate: boolean };

/** The whole country, for a map with nothing on it yet. */
export const COUNTRY_VIEW = { center: { lat: 56, lng: -96 }, zoom: 2.2 };

type Placeable =Pick<Location, "name" | "address" | "city">;
type Coordinates = Pick<Location, "lat" | "lng">;

const FNV_OFFSET = 2_166_136_261;
const FNV_PRIME = 16_777_619;

function hash(text: string) {
  let h = FNV_OFFSET;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), FNV_PRIME);
  return h >>> 0;
}

const KM_PER_DEGREE = 111;
const MIN_OFFSET_KM = 0.6;
const MAX_OFFSET_KM = 2.4;

const kmPerDegreeLng = (lat: number) => KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180);

/** City centre nudged by a fixed amount per store, so stores in one city don't stack. */
export function approximatePlace(store: Placeable): Place | null {
  const center = findCity(store.city);
  if (!center) return null;
  const h = hash(`${store.name}|${store.address}`.toLowerCase());
  const angle = ((h & 0xffff) / 0xffff) * 2 * Math.PI;
  const km = MIN_OFFSET_KM + ((h >>> 16) / 0xffff) * (MAX_OFFSET_KM - MIN_OFFSET_KM);
  return {
    lat: center.lat + (Math.sin(angle) * km) / KM_PER_DEGREE,
    lng: center.lng + (Math.cos(angle) * km) / kmPerDegreeLng(center.lat),
    approximate: true,
  };
}

export const exactPoint = ({ lat, lng }: Coordinates): Point | null => (lat != null && lng != null ? { lat, lng } : null);

export function placeOf(store: Placeable & Coordinates): Place | null {
  const exact = exactPoint(store);
  return exact ? { ...exact, approximate: false } : approximatePlace(store);
}

/** Straight-line distance, accurate enough to notice a pin in the wrong city. */
export const kmBetween = (a: Point, b: Point) =>
  Math.hypot((a.lat - b.lat) * KM_PER_DEGREE, (a.lng - b.lng) * kmPerDegreeLng((a.lat + b.lat) / 2));

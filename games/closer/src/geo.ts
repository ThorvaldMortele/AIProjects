/** Distances on the globe, units and number formatting. No DOM, so tests can use it. */

export interface LatLon {
  lat: number;
  lon: number;
}

const EARTH_RADIUS_KM = 6371.0088;
const KM_PER_MILE = 1.609344;
const RAD = Math.PI / 180;

/** Great-circle distance in km (haversine). */
export function distanceKm(a: LatLon, b: LatLon): number {
  return EARTH_RADIUS_KM * angle(a, b);
}

/** Angle between two points seen from the earth's centre, in radians. */
export function angle(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The middle of a few points on the sphere, and how far (radians) the farthest one is from it. */
export function spread(points: readonly LatLon[]): { center: LatLon; radius: number } {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of points) {
    const cosLat = Math.cos(p.lat * RAD);
    x += cosLat * Math.cos(p.lon * RAD);
    y += cosLat * Math.sin(p.lon * RAD);
    z += Math.sin(p.lat * RAD);
  }
  const center = {
    lat: Math.atan2(z, Math.hypot(x, y)) / RAD,
    lon: Math.atan2(y, x) / RAD,
  };
  const radius = Math.max(0, ...points.map((p) => angle(center, p)));
  return { center, radius };
}

export type Unit = "km" | "mi";

/** Rounded to 10 km or 10 mi: the city coordinates are centres, so finer numbers would be false precision. */
export function formatDistance(km: number, unit: Unit, locale?: string): string {
  const value = unit === "km" ? km : km / KM_PER_MILE;
  const rounded = Math.max(10, Math.round(value / 10) * 10);
  return `${rounded.toLocaleString(locale)} ${unit}`;
}

export interface Point {
  lat: number;
  lon: number;
}

const EARTH_RADIUS_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance between two points, in kilometres. */
export function distanceKm(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * Points every `spacingKm` along a route given as waypoints, always including
 * the first and last waypoint. Interpolation is linear in lat/lon, which is
 * close enough at the spacing we sample weather at (tens of kilometres).
 * If the route would need more than `maxPoints`, the spacing is widened so the
 * caller never fans out into hundreds of API calls.
 */
export function samplePoints(route: Point[], spacingKm: number, maxPoints: number): Point[] {
  if (route.length === 0) return [];
  if (route.length === 1) return [round(route[0])];

  const legs = route.slice(1).map((p, i) => distanceKm(route[i], p));
  const total = legs.reduce((s, d) => s + d, 0);
  const spacing = Math.max(spacingKm, total / Math.max(1, maxPoints - 1));

  const out: Point[] = [round(route[0])];
  let carried = 0; // distance travelled since the last sample
  for (let i = 0; i < legs.length; i++) {
    const a = route[i];
    const b = route[i + 1];
    const leg = legs[i];
    let along = spacing - carried;
    while (along < leg) {
      const t = along / leg;
      out.push(round({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t }));
      along += spacing;
    }
    carried = leg - (along - spacing);
  }
  const last = round(route[route.length - 1]);
  const tail = out[out.length - 1];
  if (tail.lat !== last.lat || tail.lon !== last.lon) out.push(last);
  return out.slice(0, maxPoints);
}

/** The NWS API accepts at most four decimal places. */
function round(p: Point): Point {
  return { lat: Number(p.lat.toFixed(4)), lon: Number(p.lon.toFixed(4)) };
}

import { samplePoints, type Point } from "./geo.js";
import { mapLimit, type Alert, type NwsClient } from "./nws.js";

export interface RouteAlert extends Alert {
  /** Indexes of the sampled points this alert covers, in route order. */
  atSamples: number[];
}

export interface RouteReport {
  sampled: Point[];
  alerts: RouteAlert[];
  /** Sample points the NWS could not answer for (for example, outside the US). */
  failed: { point: Point; error: string }[];
}

const SEVERITY_RANK: Record<string, number> = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3 };

/**
 * Check active alerts along a route. One alert usually covers many sample
 * points (a county-wide winter storm warning, say), so alerts are merged by id
 * and returned once, most severe first, with the samples they cover.
 */
export async function alertsAlongRoute(
  nws: NwsClient,
  route: Point[],
  spacingKm = 25,
  maxPoints = 40,
): Promise<RouteReport> {
  const sampled = samplePoints(route, spacingKm, maxPoints);
  const byId = new Map<string, RouteAlert>();
  const failed: RouteReport["failed"] = [];

  const results = await mapLimit(sampled, 4, async (p) => {
    try {
      return await nws.alerts(p);
    } catch (e) {
      failed.push({ point: p, error: (e as Error).message });
      return [];
    }
  });

  results.forEach((alerts, i) => {
    for (const a of alerts) {
      const seen = byId.get(a.id);
      if (seen) seen.atSamples.push(i);
      else byId.set(a.id, { ...a, atSamples: [i] });
    }
  });

  const alerts = [...byId.values()].sort(
    (a, b) =>
      (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9) || a.atSamples[0] - b.atSamples[0],
  );
  return { sampled, alerts, failed };
}

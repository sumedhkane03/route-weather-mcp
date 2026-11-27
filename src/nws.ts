import type { Point } from "./geo.js";

/**
 * Minimal client for the National Weather Service API (https://api.weather.gov).
 * It needs no key, only a User-Agent that identifies the application.
 */

export interface Alert {
  id: string;
  event: string;
  severity: string;
  headline: string;
  areaDesc: string;
  effective: string;
  expires: string;
}

export interface ForecastPeriod {
  name: string;
  temperature: number;
  temperatureUnit: string;
  windSpeed: string;
  shortForecast: string;
}

export type Fetch = typeof fetch;

export class NwsError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

export class NwsClient {
  constructor(
    private readonly fetchImpl: Fetch = fetch,
    private readonly userAgent = "route-weather-mcp (github.com/sumedhkane03/route-weather-mcp)",
    private readonly base = "https://api.weather.gov",
  ) {}

  /** Active alerts whose area contains the point. */
  async alerts(p: Point): Promise<Alert[]> {
    const body = await this.get(`/alerts/active?point=${p.lat},${p.lon}`);
    const features: any[] = body?.features ?? [];
    return features.map((f) => ({
      id: String(f.properties?.id ?? f.id),
      event: f.properties?.event ?? "Unknown",
      severity: f.properties?.severity ?? "Unknown",
      headline: f.properties?.headline ?? "",
      areaDesc: f.properties?.areaDesc ?? "",
      effective: f.properties?.effective ?? "",
      expires: f.properties?.expires ?? "",
    }));
  }

  /** The next few forecast periods for the point. Two calls: point -> grid, grid -> forecast. */
  async forecast(p: Point, periods = 4): Promise<{ place: string; periods: ForecastPeriod[] }> {
    const point = await this.get(`/points/${p.lat},${p.lon}`);
    const url: string | undefined = point?.properties?.forecast;
    if (!url) throw new NwsError("NWS has no forecast for this point (outside the US?)");
    const rel = point.properties.relativeLocation?.properties;
    const place = rel ? `${rel.city}, ${rel.state}` : `${p.lat},${p.lon}`;
    const body = await this.get(url);
    const list: any[] = body?.properties?.periods ?? [];
    return {
      place,
      periods: list.slice(0, periods).map((x) => ({
        name: x.name,
        temperature: x.temperature,
        temperatureUnit: x.temperatureUnit,
        windSpeed: x.windSpeed,
        shortForecast: x.shortForecast,
      })),
    };
  }

  /** GET with one retry on 5xx/429, since the NWS API is occasionally flaky. */
  private async get(pathOrUrl: string, attempt = 0): Promise<any> {
    const url = pathOrUrl.startsWith("http") ? pathOrUrl : this.base + pathOrUrl;
    const res = await this.fetchImpl(url, {
      headers: { "User-Agent": this.userAgent, Accept: "application/geo+json" },
    });
    if ((res.status >= 500 || res.status === 429) && attempt === 0) {
      await new Promise((r) => setTimeout(r, 500));
      return this.get(pathOrUrl, 1);
    }
    if (res.status === 404) throw new NwsError("NWS has no data for this point (outside the US?)", 404);
    if (!res.ok) throw new NwsError(`NWS request failed: ${res.status} ${res.statusText}`, res.status);
    return res.json();
  }
}

/** Run `fn` over `items` with at most `limit` calls in flight, keeping input order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

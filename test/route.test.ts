import { test } from "node:test";
import assert from "node:assert/strict";
import { NwsClient, type Fetch } from "../src/nws.js";
import { alertsAlongRoute } from "../src/route.js";

/** A fake fetch: alerts depend on longitude so different parts of the route see different weather. */
function fakeFetch(calls: string[]): Fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push(u);
    assert.match(String((init?.headers as Record<string, string>)["User-Agent"]), /route-weather-mcp/);
    const lon = Number(new URL(u).searchParams.get("point")!.split(",")[1]);
    const features = [];
    if (lon < -78) features.push({ properties: { id: "storm", event: "Winter Storm Warning", severity: "Severe", headline: "Heavy snow" } });
    if (lon > -77.5) features.push({ properties: { id: "wind", event: "Wind Advisory", severity: "Minor", headline: "Gusts" } });
    if (lon < -79.5) return new Response("down", { status: 503 });
    return new Response(JSON.stringify({ features }), { status: 200 });
  }) as Fetch;
}

test("alerts are merged across samples and sorted most severe first", async () => {
  const calls: string[] = [];
  const nws = new NwsClient(fakeFetch(calls), "route-weather-mcp test");
  const r = await alertsAlongRoute(nws, [{ lat: 39.29, lon: -76.61 }, { lat: 40.44, lon: -79.99 }], 30);

  assert.equal(calls.length >= r.sampled.length, true);
  assert.deepEqual(r.alerts.map((a) => a.id), ["storm", "wind"]);
  const storm = r.alerts[0];
  assert.ok(storm.atSamples.length > 1, "one storm alert should cover several samples");
  assert.equal(new Set(storm.atSamples).size, storm.atSamples.length);
});

test("points the API fails on are reported, not thrown", async () => {
  const nws = new NwsClient(fakeFetch([]), "route-weather-mcp test");
  const r = await alertsAlongRoute(nws, [{ lat: 39.29, lon: -76.61 }, { lat: 40.44, lon: -79.99 }], 30);
  assert.ok(r.failed.length >= 1);
  assert.match(r.failed[0].error, /503/);
});

#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { NwsClient } from "./nws.js";
import { alertsAlongRoute } from "./route.js";

const point = { lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) };

export function buildServer(nws = new NwsClient()): McpServer {
  const server = new McpServer({ name: "route-weather", version: "0.1.0" });

  server.registerTool(
    "alerts_at_point",
    {
      title: "Weather alerts at a point",
      description: "Active National Weather Service alerts covering a US location.",
      inputSchema: point,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ lat, lon }) => {
      const alerts = await nws.alerts({ lat, lon });
      const text = alerts.length
        ? alerts.map((a) => `${a.severity}: ${a.event} until ${a.expires}\n${a.headline}`).join("\n\n")
        : "No active alerts.";
      return { content: [{ type: "text", text }] };
    },
  );

  server.registerTool(
    "forecast_at_point",
    {
      title: "Forecast at a point",
      description: "The next few NWS forecast periods for a US location.",
      inputSchema: { ...point, periods: z.number().int().min(1).max(14).default(4) },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ lat, lon, periods }) => {
      const f = await nws.forecast({ lat, lon }, periods);
      const lines = f.periods.map(
        (p) => `${p.name}: ${p.temperature}°${p.temperatureUnit}, wind ${p.windSpeed}, ${p.shortForecast}`,
      );
      return { content: [{ type: "text", text: `Forecast near ${f.place}\n${lines.join("\n")}` }] };
    },
  );

  server.registerTool(
    "alerts_along_route",
    {
      title: "Weather alerts along a route",
      description:
        "Samples a driving route every `spacing_km` and returns each active NWS alert once, most severe first, " +
        "with where along the route it applies. Waypoints are lat/lon pairs in driving order.",
      inputSchema: {
        waypoints: z.array(z.object(point)).min(1).max(200),
        spacing_km: z.number().min(5).max(200).default(25),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ waypoints, spacing_km }) => {
      const r = await alertsAlongRoute(nws, waypoints, spacing_km);
      const head = `Checked ${r.sampled.length} points along the route.`;
      const body = r.alerts.length
        ? r.alerts
            .map((a) => {
              const first = r.sampled[a.atSamples[0]];
              return `${a.severity}: ${a.event} (${a.atSamples.length} of ${r.sampled.length} points, first near ${first.lat},${first.lon})\n${a.headline}`;
            })
            .join("\n\n")
        : "No active alerts along the route.";
      const tail = r.failed.length ? `\n\n${r.failed.length} points could not be checked: ${r.failed[0].error}` : "";
      return { content: [{ type: "text", text: `${head}\n\n${body}${tail}` }] };
    },
  );

  return server;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("server.js")) {
  await buildServer().connect(new StdioServerTransport());
}

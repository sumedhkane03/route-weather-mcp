# route-weather-mcp

An [MCP](https://modelcontextprotocol.io) server that lets an AI assistant check the weather along a driving route, using the
National Weather Service API (no key needed).

I work on software for trucking fleets. A dispatcher's question is rarely "what's the weather in Pittsburgh?" It's "is there
anything on I-70 between here and there tonight?" This server answers that: give it the waypoints of a route and it samples
the route every few dozen kilometres, asks the NWS for active alerts at each point, and returns each alert once, most severe
first, with how much of the route it covers.

## Tools

| Tool | What it does |
|---|---|
| `alerts_along_route` | Samples `waypoints` every `spacing_km` (default 25), checks active alerts at each sample, merges duplicates, sorts by severity. |
| `alerts_at_point` | Active alerts covering one location. |
| `forecast_at_point` | The next few forecast periods for one location. |

Example, from a live run (Baltimore to Chicago, sampled every 60 km):

```
Checked 18 points along the route.

Minor: Coastal Flood Advisory (1 of 18 points, first near 39.29,-76.61)
Coastal Flood Advisory issued November 27 at 11:41AM EST until November 27 at 11:00PM EST by NWS Baltimore MD/Washington DC
```

## Use it

```bash
npm install
npm run build
```

Then add it to an MCP client, for example Claude Desktop's `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "route-weather": { "command": "node", "args": ["/path/to/route-weather-mcp/dist/src/server.js"] }
  }
}
```

## Design notes

- Sampling (`src/geo.ts`): distance carries across waypoints, so a route with many short legs is still sampled evenly instead
  of restarting the spacing at each waypoint. A long route is capped at 40 samples by widening the spacing, so one call can't
  fan out into hundreds of API requests.
- Calls to the NWS run at most four at a time and retry once on a 5xx or 429. The NWS API asks clients to identify themselves
  with a User-Agent, and this one does.
- One alert usually covers many samples (a county-wide winter storm warning, say). Alerts are merged by id so the assistant
  sees each one once with its coverage, which keeps the tool output short enough to be useful in a model's context.
- A point the NWS can't answer for (outside the US, or an outage) is reported in the output rather than failing the whole route.

## Tests

```bash
npm test
```

The route tests use a fake `fetch`, so they don't depend on the live API or the current weather.

## How this was built

I built this with Claude Code as a pair programmer, the same way I write most code day to day, and reviewed and tested what
it produced. The problem comes from my day job: dispatchers asking about weather along a load's route.

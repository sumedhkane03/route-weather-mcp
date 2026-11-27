import { test } from "node:test";
import assert from "node:assert/strict";
import { distanceKm, samplePoints } from "../src/geo.js";

const baltimore = { lat: 39.2904, lon: -76.6122 };
const pittsburgh = { lat: 40.4406, lon: -79.9959 };

test("distance between Baltimore and Pittsburgh is about 315 km", () => {
  const d = distanceKm(baltimore, pittsburgh);
  assert.ok(d > 300 && d < 330, `got ${d}`);
});

test("samples include both ends and are roughly evenly spaced", () => {
  const pts = samplePoints([baltimore, pittsburgh], 50, 40);
  assert.deepEqual(pts[0], { lat: 39.2904, lon: -76.6122 });
  assert.deepEqual(pts.at(-1), { lat: 40.4406, lon: -79.9959 });
  for (let i = 1; i < pts.length - 1; i++) {
    const gap = distanceKm(pts[i - 1], pts[i]);
    assert.ok(gap > 45 && gap < 55, `gap ${i} was ${gap}`);
  }
});

test("spacing carries across waypoints instead of restarting each leg", () => {
  const mid = { lat: 39.65, lon: -77.72 }; // Hagerstown, roughly on the way
  const pts = samplePoints([baltimore, mid, pittsburgh], 40, 40);
  for (let i = 1; i < pts.length - 1; i++) {
    const gap = distanceKm(pts[i - 1], pts[i]);
    assert.ok(gap < 42, `gap ${i} was ${gap}`);
  }
});

test("a long route is capped at maxPoints", () => {
  const la = { lat: 34.05, lon: -118.24 };
  const pts = samplePoints([baltimore, la], 5, 20);
  assert.ok(pts.length <= 20);
});

test("coordinates are rounded to four decimals for the NWS API", () => {
  const [p] = samplePoints([{ lat: 39.123456789, lon: -76.987654321 }], 10, 10);
  assert.deepEqual(p, { lat: 39.1235, lon: -76.9877 });
});

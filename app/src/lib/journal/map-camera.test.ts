import { describe, it, expect } from "vitest";
import { fitCamera, transformCamera, project, world } from "./map-camera";
describe("map navigation", () => {
  const center = { x: 0.5, y: 0.5, zoom: 4 };
  it("keeps the place under a moving pinch midpoint at fractional zoom", () => {
    const from = { x: 130, y: 75 },
      to = { x: 145, y: 70 };
    const result = transformCamera(center, from, to, 0.6);
    expect(result.zoom).toBeCloseTo(4.6);
    for (const axis of ["x", "y"] as const) {
      expect(result[axis] + to[axis] / world(result.zoom)).toBeCloseTo(
        center[axis] + from[axis] / world(center.zoom),
        10
      );
    }
  });
  it("wraps the longitude and clamps latitude, even at the zoom limit", () => {
    expect(
      transformCamera(center, { x: 0, y: 0 }, { x: 400, y: 800 }, -10)
    ).toEqual({ x: 0.9375, y: 0, zoom: 0 });
  });
  it("fits all stops on a narrow screen, including high latitudes", () => {
    const points = [project(70, 140), project(-35, -95)];
    const c = fitCamera(points, 360, 405);
    for (const p of points) {
      expect(Math.abs(p.x - c.x) * world(c.zoom)).toBeLessThanOrEqual(133);
      expect(Math.abs(p.y - c.y) * world(c.zoom)).toBeLessThanOrEqual(133);
    }
    expect(fitCamera([points[0], points[0]], 320, 240).zoom).toBe(10);
  });
});

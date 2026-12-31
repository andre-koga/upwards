export interface Point {
  x: number;
  y: number;
}
export interface Camera extends Point {
  zoom: number;
}
export const world = (zoom: number) => 256 * 2 ** zoom;
export const project = (lat: number, lon: number): Point => ({
  x: (lon + 180) / 360,
  y:
    (1 -
      Math.asinh(
        Math.tan((Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180)
      ) /
        Math.PI) /
    2,
});

// Coordinates in world fractions. Keep the map point under the old centroid
// underneath the moving centroid, including when zoom hits either limit.
export function transformCamera(
  camera: Camera,
  from: Point,
  to: Point,
  delta: number
): Camera {
  const zoom = Math.max(0, Math.min(18, camera.zoom + delta));
  const x = camera.x + from.x / world(camera.zoom) - to.x / world(zoom);
  const y = camera.y + from.y / world(camera.zoom) - to.y / world(zoom);
  return { x: x - Math.floor(x), y: Math.min(1, Math.max(0, y)), zoom };
}
export function fitCamera(
  points: Point[],
  width: number,
  height: number
): Camera {
  if (!points.length) return { ...project(20, 0), zoom: 1 };
  let left = 1,
    right = 0,
    top = 1,
    bottom = 0;
  for (const p of points) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  }
  const scale = Math.min(
    Math.max(100, width - 96) / (right - left),
    Math.max(100, height - 140) / (bottom - top)
  );
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    zoom: Math.max(0, Math.min(10, Math.log2(scale / 256))),
  };
}

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type KeyboardEvent,
} from "react";
import {
  fitCamera,
  project,
  transformCamera,
  world,
  type Point,
  type Camera,
} from "@/lib/journal/map-camera";

function gesture(points: Map<number, Point>) {
  const [a, b] = points.values();
  return b
    ? {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      }
    : { ...a, distance: 1 };
}

export function useMapCamera(
  places: readonly { lat?: number | null; lon?: number | null }[],
  captureWheel: boolean
) {
  const mapRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const [size, setSize] = useState({ width: 400, height: 300 });
  const [custom, setCustom] = useState<Camera | null>(null);
  const initial = useMemo(
    () =>
      fitCamera(
        places.flatMap((p) =>
          p.lat != null &&
          p.lon != null &&
          Number.isFinite(p.lat) &&
          Number.isFinite(p.lon)
            ? [project(p.lat, p.lon)]
            : []
        ),
        size.width,
        size.height
      ),
    [places, size]
  );
  const camera = custom ?? initial;
  const { zoom } = camera;
  const level = Math.floor(zoom);
  const pixels = world(zoom);
  const span = 2 ** level;
  const tileSize = pixels / span;
  const tiles = [];
  const cx = camera.x * span,
    cy = camera.y * span;
  const rx = size.width / 2 / tileSize,
    ry = size.height / 2 / tileSize;
  for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
    for (
      let y = Math.max(0, Math.floor(cy - ry));
      y < Math.min(span, cy + ry);
      y++
    ) {
      tiles.push({
        id: x,
        x: ((x % span) + span) % span,
        y,
        left: (x - cx) * tileSize,
        top: (y - cy) * tileSize,
      });
    }
  }
  const position = (lat: number, lon: number) => {
    const point = project(lat, lon);
    const dx = point.x - camera.x;
    return {
      left: (dx - Math.round(dx)) * pixels,
      top: (point.y - camera.y) * pixels,
    };
  };
  useEffect(() => {
    const el = mapRef.current!;
    const observer = new ResizeObserver(([{ contentRect: r }]) =>
      setSize({ width: r.width, height: r.height })
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = mapRef.current!;
    function wheel(e: WheelEvent) {
      if (!captureWheel && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const point = {
        x: e.clientX - rect.left - rect.width / 2,
        y: e.clientY - rect.top - rect.height / 2,
      };
      const amount =
        -e.deltaY * (e.deltaMode === 1 ? 0.15 : e.ctrlKey ? 0.02 : 0.005);
      setCustom((c) =>
        transformCamera(
          c ?? initial,
          point,
          point,
          Math.max(-1, Math.min(1, amount))
        )
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [captureWheel, initial]);
  function change(delta: number, x = 0, y = 0) {
    setCustom((c) =>
      transformCamera(c ?? initial, { x, y }, { x: 0, y: 0 }, delta)
    );
  }
  const end = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };
  const local = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - r.left - r.width / 2,
      y: e.clientY - r.top - r.height / 2,
    };
  };
  const handlers = {
    tabIndex: 0,
    onKeyDown(e: KeyboardEvent) {
      if (e.target !== e.currentTarget) return;
      switch (e.key) {
        case "ArrowUp":
          change(0, 0, -64);
          break;
        case "ArrowDown":
          change(0, 0, 64);
          break;
        case "ArrowLeft":
          change(0, -64);
          break;
        case "ArrowRight":
          change(0, 64);
          break;
        case "+":
        case "=":
          change(1);
          break;
        case "-":
          change(-1);
          break;
        case "Home":
          setCustom(null);
          break;
        default:
          return;
      }
      e.preventDefault();
      e.stopPropagation();
    },
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (
        e.button !== 0 ||
        pointers.current.size >= 2 ||
        (e.target as Element).closest("button,a")
      )
        return;
      e.stopPropagation();
      pointers.current.set(e.pointerId, local(e));
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      const points = pointers.current;
      if (!points.has(e.pointerId)) return;
      e.stopPropagation();
      const from = gesture(points);
      points.set(e.pointerId, local(e));
      const to = gesture(points);
      setCustom((c) =>
        transformCamera(
          c ?? initial,
          from,
          to,
          Math.log2(to.distance / from.distance)
        )
      );
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
  };
  return {
    handlers,
    mapRef,
    zoom,
    tiles,
    tileSize,
    level,
    position,
    zoomBy: change,
    reset: () => setCustom(null),
  };
}

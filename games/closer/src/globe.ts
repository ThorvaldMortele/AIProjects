/**
 * The animated globe: an orthographic canvas view with a flying camera, great-circle arcs that
 * draw themselves, popping city markers and the trail of the trip so far. Drag to spin it.
 * Colours come from the shared theme's CSS variables.
 */
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import landTopology from "world-atlas/land-110m.json";
import { spread } from "./geo";

/** [longitude, latitude], the d3 order. */
export type Pt = [number, number];

export interface Marker {
  at: Pt;
  label: string;
  kind: "anchor" | "option" | "good" | "bad" | "stop";
  /** Delay before it pops in, ms. */
  delay?: number;
}

export interface Arc {
  from: Pt;
  to: Pt;
  kind: "good" | "bad" | "plain";
  delay?: number;
  duration?: number;
  /** Shown at the middle of the arc once it is drawn. A function, so a unit switch updates it. */
  label?: () => string;
}

/** A guess the player dropped on the map. Only drawn, never scored. */
export interface Pin {
  /** Stable id, so moving one pin doesn't replay the drop of the other. */
  id: string;
  at: Pt;
  label: string;
  /** Draw a guide line from here (the anchor) to the pin. */
  from?: Pt;
  /** Second label line, e.g. the distance from the anchor. */
  note?: () => string;
  /** After the reveal: the real place, joined to the pin by a dotted line. */
  truth?: Pt;
}

interface Timed<T> {
  item: T;
  start: number;
}

interface Camera {
  center: Pt;
  zoom: number;
}

const topology = landTopology as unknown as Topology<{ land: GeometryCollection }>;
const LAND = feature(topology, topology.objects.land);

/** Decode scripts/map-data.mjs's format: [lon, lat, dLon, dLat, ...] in 1/scale degrees. */
function unpack(flat: readonly number[], scale: number): Pt[] {
  const points: Pt[] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i + 1 < flat.length; i += 2) {
    x += flat[i]!;
    y += flat[i + 1]!;
    points.push([x / scale, y / scale]);
  }
  return points;
}
const GRATICULE = geoGraticule10();
const SPHERE: GeoPermissibleObjects = { type: "Sphere" };
const HALF_PI = Math.PI / 2;

/** Zoom limits. Past about 6x the 1:110m coastline gets too coarse to be worth it. */
const MIN_ZOOM = 0.85;
const MAX_ZOOM = 6;
const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export class Globe {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly projection = geoOrthographic().clipAngle(90).precision(0.4);
  private readonly path;
  private readonly reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  private colors = readColors();

  private width = 0;
  private height = 0;
  private radius = 0;

  private camera: Camera = { center: [0, 20], zoom: 1 };
  private flight: { from: Camera; to: Camera; start: number; duration: number; dip: number } | null = null;
  private spinning = false;
  private home: Camera = { center: [0, 20], zoom: 1 };
  /** Lakes and borders load after the first frame, to keep the main bundle small. */
  private lakes: GeoPermissibleObjects | null = null;
  private showBorders = false;
  /** Country borders, loaded the first time they are shown (Hard never needs them). */
  private borders: GeoPermissibleObjects | null = null;
  private bordersLoading = false;
  private drag: { x: number; y: number; id: number; moved: number; at: number } | null = null;
  /** Fingers on the globe, for pinch zoom. */
  private touches = new Map<number, { x: number; y: number }>();
  private pinch: { distance: number; zoom: number; at: Pt | null } | null = null;
  private lastInput = 0;

  private trail: Pt[] = [];
  private markers: Timed<Marker>[] = [];
  private arcs: Timed<Arc>[] = [];
  private pins: Timed<Pin>[] = [];

  /** Called with the map position when the player taps the globe (not when they drag it). */
  onTap: ((at: Pt) => void) | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.path = geoPath(this.projection, this.ctx);
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    this.listen();
    import("./data/lakes.json")
      .then(({ default: data }) => {
        this.lakes = { type: "MultiPolygon", coordinates: data.polygons.map((rings) => rings.map((ring) => unpack(ring, data.scale))) };
      })
      .catch(() => {}); // the globe works without them
    const frame = (now: number) => {
      this.tick(now);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /** Fly the camera to a point and zoom. This becomes the view that recenter() returns to. */
  look(center: Pt, zoom = 1, ms?: number): void {
    this.home = { center, zoom };
    this.fly({ center, zoom }, ms);
  }

  /** Show or hide country borders. The first time, they load in the background. */
  setBorders(on: boolean): void {
    this.showBorders = on;
    if (!on || this.borders || this.bordersLoading) return;
    this.bordersLoading = true;
    import("./data/borders.json")
      .then(({ default: data }) => {
        this.borders = { type: "MultiLineString", coordinates: data.lines.map((line) => unpack(line, data.scale)) };
      })
      .catch(() => {
        this.bordersLoading = false; // try again next time
      });
  }

  /** Zoom in (factor > 1) or out, keeping the centre. */
  zoomBy(factor: number): void {
    this.lastInput = performance.now();
    this.fly({ center: [...this.camera.center] as Pt, zoom: clampZoom(this.camera.zoom * factor) }, 260);
  }

  /** Back to the view the game last chose, after the player zoomed or spun away from it. */
  recenter(): void {
    this.fly({ center: [...this.home.center] as Pt, zoom: this.home.zoom });
  }

  private fly(to: Camera, ms?: number): void {
    const from = { center: [...this.camera.center] as Pt, zoom: this.camera.zoom };
    const distance = geoDistance(from.center, to.center);
    const duration = this.reduced ? 0 : (ms ?? 650 + 700 * (distance / Math.PI));
    this.flight = { from, to, start: performance.now(), duration, dip: Math.min(0.45, distance / 3) };
  }

  /** Fly to fit these points with some room for labels. */
  fit(points: readonly Pt[], ms?: number): void {
    const { center, radius } = spread(points.map(([lon, lat]) => ({ lon, lat })));
    const zoom = radius >= HALF_PI ? 1 : Math.min(MAX_ZOOM, Math.max(1, 0.7 / Math.max(0.01, Math.sin(radius))));
    this.look([center.lon, center.lat], zoom, ms);
  }

  /** The trip so far, drawn as one line through these stops. */
  setTrail(stops: readonly Pt[]): void {
    this.trail = [...stops];
  }

  setMarkers(markers: readonly Marker[]): void {
    const now = performance.now();
    this.markers = markers.map((item) => ({ item, start: now + (this.reduced ? 0 : (item.delay ?? 0)) }));
  }

  setArcs(arcs: readonly Arc[]): void {
    const now = performance.now();
    this.arcs = arcs.map((item) => ({ item, start: now + (this.reduced ? 0 : (item.delay ?? 0)) }));
  }

  setPins(pins: readonly Pin[]): void {
    const now = performance.now();
    this.pins = pins.map((item) => {
      const old = this.pins.find((p) => p.item.id === item.id && p.item.at[0] === item.at[0] && p.item.at[1] === item.at[1]);
      return { item, start: old?.start ?? (this.reduced ? 0 : now) };
    });
  }

  /** Slow idle rotation, for the finished screen. */
  spin(on: boolean): void {
    this.spinning = on && !this.reduced;
  }

  /** Time an arc takes to draw, so the page can wait for it. */
  arcTime(arc: Arc): number {
    return this.reduced ? 0 : (arc.delay ?? 0) + (arc.duration ?? 900);
  }

  // ---------------------------------------------------------------- frame

  private tick(now: number): void {
    this.move(now);
    const { ctx, width, height, colors } = this;
    if (width === 0) return;
    const r = this.radius * this.camera.zoom;
    const cx = width / 2;
    const cy = height / 2;
    this.aim();

    ctx.clearRect(0, 0, width, height);

    // Atmosphere glow.
    const glow = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.12);
    glow.addColorStop(0, alpha(colors.accent, 0.14));
    glow.addColorStop(1, alpha(colors.accent, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // Ocean, lit from the top left.
    const ocean = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    ocean.addColorStop(0, colors.surface2);
    ocean.addColorStop(1, colors.bg);
    ctx.beginPath();
    this.path(SPHERE);
    ctx.fillStyle = ocean;
    ctx.fill();

    ctx.beginPath();
    this.path(GRATICULE);
    ctx.strokeStyle = alpha(colors.text, 0.06);
    ctx.lineWidth = 0.6;
    ctx.stroke();

    ctx.beginPath();
    this.path(LAND);
    ctx.fillStyle = alpha(colors.muted, 0.26);
    ctx.fill();
    ctx.strokeStyle = alpha(colors.muted, 0.45);
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Big lakes, in the same water as the ocean.
    if (this.lakes) {
      ctx.beginPath();
      this.path(this.lakes);
      ctx.fillStyle = ocean;
      ctx.fill();
      ctx.stroke();
    }

    if (this.showBorders && this.borders) {
      ctx.beginPath();
      this.path(this.borders);
      ctx.strokeStyle = alpha(colors.muted, 0.4);
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }

    ctx.beginPath();
    this.path(SPHERE);
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    // The trip so far: recent legs bright, older ones fading out.
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    for (let i = 1; i < this.trail.length; i++) {
      const age = this.trail.length - 1 - i;
      ctx.beginPath();
      this.path({ type: "LineString", coordinates: [this.trail[i - 1]!, this.trail[i]!] });
      ctx.strokeStyle = alpha(colors.accent, Math.max(0.12, 0.6 * 0.8 ** age));
      ctx.stroke();
    }
    ctx.setLineDash([]);

    for (const { item } of this.pins) this.drawPinLines(item);
    for (const { item, start } of this.arcs) this.drawArc(item, start, now);
    for (const { item, start } of this.pins) this.drawPin(item, start, now);
    for (const { item, start } of this.markers) this.drawMarker(item, start, now);
    for (const { item, start } of this.arcs) this.drawArcLabel(item, start, now);
  }

  private drawPinLines(pin: Pin): void {
    const { ctx, colors } = this;
    const line = (from: Pt, dash: number[], color: string, width: number) => {
      ctx.beginPath();
      this.path({ type: "LineString", coordinates: [from, pin.at] });
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
      ctx.setLineDash([]);
    };
    if (pin.truth) line(pin.truth, [2, 4], alpha(colors.text, 0.45), 1.5);
    else if (pin.from) line(pin.from, [3, 5], alpha(colors.text, 0.4), 1.5);
  }

  private drawPin(pin: Pin, start: number, now: number): void {
    const p = this.screen(pin.at);
    if (!p) return;
    const { ctx, colors } = this;
    const t = this.reduced ? 1 : clamp01((now - start) / 380);
    const x = p[0];
    const y = p[1] - (1 - easeOutBack(t)) * 26; // drops in from above
    const opacity = (pin.truth ? 0.55 : 1) * p[2] * Math.min(1, t * 3);

    // A teardrop: round head, point on the spot.
    const r = 7;
    const cy = y - 17;
    const spread = Math.acos(r / 17);
    ctx.globalAlpha = opacity;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, cy, r, Math.PI / 2 + spread, Math.PI / 2 - spread);
    ctx.closePath();
    ctx.fillStyle = colors.text;
    ctx.fill();
    ctx.strokeStyle = colors.bg;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, cy, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = colors.bg;
    ctx.fill();
    ctx.globalAlpha = 1;

    if (pin.truth) return; // after the reveal the real marker carries the name
    const right = x < this.width - 110;
    const lx = x + (right ? 11 : -11);
    const align = right ? "left" : "right";
    this.label(pin.label, lx, cy + 4, colors.text, opacity, align, 600);
    if (pin.note) this.label(pin.note(), lx, cy + 20, colors.muted, opacity, align, 600);
  }

  private move(now: number): void {
    const f = this.flight;
    if (f) {
      const t = f.duration === 0 ? 1 : clamp01((now - f.start) / f.duration);
      const e = easeInOut(t);
      const center = geoInterpolate(f.from.center, f.to.center)(e) as Pt;
      const zoom = (f.from.zoom + (f.to.zoom - f.from.zoom) * e) / (1 + f.dip * Math.sin(Math.PI * e));
      this.camera = { center, zoom };
      if (t >= 1) this.flight = null;
    } else if (this.spinning && !this.drag && now - this.lastInput > 2500) {
      const [lon, lat] = this.camera.center;
      this.camera = { ...this.camera, center: [lon + 0.08, lat + (12 - lat) * 0.002] };
    }
  }

  private drawArc(arc: Arc, start: number, now: number): void {
    const duration = this.reduced ? 0 : (arc.duration ?? 900);
    const t = duration === 0 ? (now >= start ? 1 : 0) : easeInOut(clamp01((now - start) / duration));
    if (t <= 0) return;
    const tip = geoInterpolate(arc.from, arc.to)(t) as Pt;
    const { ctx } = this;
    const color = this.arcColor(arc);
    ctx.beginPath();
    this.path({ type: "LineString", coordinates: [arc.from, tip] });
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.stroke();
    if (t < 1) this.dot(tip, 4, color, 1);
  }

  private drawArcLabel(arc: Arc, start: number, now: number): void {
    if (!arc.label) return;
    const duration = this.reduced ? 0 : (arc.duration ?? 900);
    const fade = this.reduced ? 1 : clamp01((now - start - duration) / 250);
    if (fade <= 0) return;
    // Under the destination's name, on the same side, so short arcs don't collide with labels.
    const p = this.screen(arc.to);
    if (!p) return;
    const right = p[0] < this.width - 110;
    const color = arc.kind === "plain" ? this.colors.muted : this.arcColor(arc);
    this.label(arc.label(), p[0] + (right ? 12 : -12), p[1] + 20, color, fade * p[2], right ? "left" : "right", 700);
  }

  private drawMarker(marker: Marker, start: number, now: number): void {
    const age = now - start;
    if (age < 0) return;
    const p = this.screen(marker.at);
    if (!p) return;
    const [x, y, edge] = p;
    const { colors, ctx } = this;
    const pop = this.reduced ? 1 : easeOutBack(clamp01(age / 420));
    if (marker.kind === "stop") {
      this.dot(marker.at, 3 * pop, colors.accent, edge);
      return;
    }
    const color =
      marker.kind === "anchor" ? colors.accent : marker.kind === "good" ? colors.good : marker.kind === "bad" ? colors.bad : colors.text;
    if (marker.kind === "anchor" && !this.reduced) {
      const pulse = (now / 1400) % 1;
      ctx.beginPath();
      ctx.arc(x, y, 6 + pulse * 16, 0, Math.PI * 2);
      ctx.strokeStyle = alpha(color, (1 - pulse) * 0.6 * edge);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    this.dot(marker.at, 6 * pop, color, edge);
    const right = x < this.width - 110;
    this.label(marker.label, x + (right ? 12 : -12), y + 4, colors.text, edge * clamp01(pop), right ? "left" : "right", 650);
  }

  private dot(at: Pt, radius: number, color: string, opacity: number): void {
    const p = this.screen(at);
    if (!p || radius <= 0) return;
    const { ctx } = this;
    ctx.globalAlpha = opacity * p[2];
    ctx.beginPath();
    ctx.arc(p[0], p[1], radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = this.colors.bg;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private label(text: string, x: number, y: number, color: string, opacity: number, align: CanvasTextAlign, weight: number): void {
    if (opacity <= 0) return;
    const { ctx } = this;
    ctx.globalAlpha = opacity;
    ctx.font = `${weight} 13px ${this.colors.font}`;
    ctx.textAlign = align;
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = this.colors.bg;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.globalAlpha = 1;
  }

  /** Screen position plus an opacity that fades points out as they go round the edge. Null when hidden. */
  private screen(at: Pt): [number, number, number] | null {
    const away = geoDistance(at, this.camera.center);
    if (away > HALF_PI) return null;
    const p = this.projection(at);
    if (!p) return null;
    return [p[0], p[1], clamp01((HALF_PI - away) / 0.12)];
  }

  private arcColor(arc: Arc): string {
    return arc.kind === "good" ? this.colors.good : arc.kind === "bad" ? this.colors.bad : alpha(this.colors.text, 0.5);
  }

  // ---------------------------------------------------------------- size and input

  private resize(): void {
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.radius = Math.min(this.width, this.height) / 2 - 10;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.colors = readColors();
  }

  /** Point the projection at the camera. */
  private aim(): void {
    this.projection
      .scale(this.radius * this.camera.zoom)
      .translate([this.width / 2, this.height / 2])
      .rotate([-this.camera.center[0], -this.camera.center[1]]);
  }

  /**
   * Set the zoom and turn the globe so the map point `at` stays at canvas point (x, y): the
   * point under the mouse or between the fingers. Without a point, or when the point can't
   * stay there (zooming out near the edge), it zooms around the centre instead.
   */
  private zoomAround(zoom: number, x: number, y: number, at: Pt | null): void {
    const before = this.camera.center;
    this.camera = { ...this.camera, zoom };
    if (!at) return;
    // Where `at` lands on the canvas with the camera centred here.
    const screen = (center: Pt): [number, number] | null => {
      this.camera = { ...this.camera, center };
      this.aim();
      return this.projection(at);
    };
    // Newton's method on the centre: a few steps, with the slope measured numerically.
    const h = 0.01;
    for (let i = 0; i < 6; i++) {
      const c = this.camera.center;
      const p = screen(c);
      if (!p || geoDistance(at, c) > HALF_PI * 0.95) break;
      const ex = x - p[0];
      const ey = y - p[1];
      if (Math.hypot(ex, ey) < 0.5) return;
      const pLon = screen([c[0] + h, c[1]]);
      const pLat = screen([c[0], c[1] + h]);
      if (!pLon || !pLat) break;
      const [a, b, cc, d] = [(pLon[0] - p[0]) / h, (pLat[0] - p[0]) / h, (pLon[1] - p[1]) / h, (pLat[1] - p[1]) / h];
      const det = a * d - b * cc;
      if (Math.abs(det) < 1e-9) break;
      const step = (v: number) => Math.max(-30, Math.min(30, v));
      const dLon = step((d * ex - b * ey) / det);
      const dLat = step((a * ey - cc * ex) / det);
      this.camera = { ...this.camera, center: [c[0] + dLon, Math.max(-80, Math.min(80, c[1] + dLat))] };
    }
    const p = screen(this.camera.center);
    if (!p || Math.hypot(x - p[0], y - p[1]) > 2) this.camera = { ...this.camera, center: before };
  }

  /** A client (page) position in canvas coordinates. */
  private local(clientX: number, clientY: number): [number, number] {
    const box = this.canvas.getBoundingClientRect();
    return [clientX - box.left, clientY - box.top];
  }

  private listen(): void {
    const c = this.canvas;
    const spanOf = () => {
      const [a, b] = [...this.touches.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const midOf = (): [number, number] => {
      const [a, b] = [...this.touches.values()];
      return a && b ? this.local((a.x + b.x) / 2, (a.y + b.y) / 2) : [this.width / 2, this.height / 2];
    };
    c.addEventListener("pointerdown", (e) => {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.lastInput = performance.now();
      c.setPointerCapture(e.pointerId);
      if (this.touches.size === 2) {
        // Second finger: pinch from here on. This is never a tap or a drag.
        // The place between the fingers stays between them, so a pinch can also pan.
        this.aim();
        this.pinch = { distance: Math.max(1, spanOf()), zoom: this.camera.zoom, at: this.mapPoint(...midOf()) };
        this.drag = null;
        this.flight = null;
        return;
      }
      if (this.touches.size === 1) this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0, at: performance.now() };
    });
    c.addEventListener("pointermove", (e) => {
      if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.touches.size >= 2) {
        const [x, y] = midOf();
        this.zoomAround(clampZoom((this.pinch.zoom * spanOf()) / this.pinch.distance), x, y, this.pinch.at);
        this.lastInput = performance.now();
        return;
      }
      if (!this.drag || this.drag.id !== e.pointerId) return;
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      const moved = this.drag.moved + Math.hypot(dx, dy);
      this.drag = { ...this.drag, x: e.clientX, y: e.clientY, moved };
      this.lastInput = performance.now();
      if (moved < 6) return; // still a tap, not a drag
      this.flight = null;
      const perPixel = 180 / Math.PI / (this.radius * this.camera.zoom);
      const [lon, lat] = this.camera.center;
      this.camera = { ...this.camera, center: [lon - dx * perPixel, Math.max(-80, Math.min(80, lat + dy * perPixel))] };
    });
    c.addEventListener("pointerup", (e) => {
      this.touches.delete(e.pointerId);
      const drag = this.drag;
      this.drag = null;
      this.lastInput = performance.now();
      if (this.pinch) {
        // One finger left after a pinch: let it keep spinning the globe, but never count it as a tap.
        if (this.touches.size === 0) this.pinch = null;
        const [id, rest] = [...this.touches.entries()][0] ?? [];
        if (id !== undefined && rest) this.drag = { ...rest, id, moved: Infinity, at: 0 };
        return;
      }
      if (!drag || drag.moved >= 6 || performance.now() - drag.at > 600 || !this.onTap) return;
      const box = c.getBoundingClientRect();
      const at = this.mapPoint(e.clientX - box.left, e.clientY - box.top);
      if (at) this.onTap(at);
    });
    c.addEventListener("pointercancel", (e) => {
      this.touches.delete(e.pointerId);
      if (this.touches.size === 0) this.pinch = null;
      this.drag = null;
      this.lastInput = performance.now();
    });
    // Mouse wheel and trackpad pinch (which arrives as ctrl + wheel), towards the mouse.
    // At a zoom limit the page scrolls instead.
    c.addEventListener(
      "wheel",
      (e) => {
        const step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        const zoom = clampZoom(this.camera.zoom * Math.exp(-step * (e.ctrlKey ? 0.01 : 0.0015)));
        if (Math.abs(zoom - this.camera.zoom) < 1e-6) return;
        e.preventDefault();
        this.flight = null;
        const [x, y] = this.local(e.clientX, e.clientY);
        this.aim();
        this.zoomAround(zoom, x, y, this.mapPoint(x, y));
        this.lastInput = performance.now();
      },
      { passive: false },
    );
  }

  /** The map position under a canvas point, or null off the globe. */
  private mapPoint(x: number, y: number): Pt | null {
    const r = this.radius * this.camera.zoom;
    if (Math.hypot(x - this.width / 2, y - this.height / 2) > r) return null;
    const at = this.projection.invert?.([x, y]);
    return at && Number.isFinite(at[0]) && Number.isFinite(at[1]) ? [at[0], at[1]] : null;
  }
}

interface Colors {
  bg: string;
  surface2: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  good: string;
  bad: string;
  font: string;
}

function readColors(): Colors {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    bg: v("--bg", "#101216"),
    surface2: v("--surface-2", "#242830"),
    border: v("--border", "#2e333c"),
    text: v("--text", "#eceef1"),
    muted: v("--muted", "#9aa1ab"),
    accent: v("--accent", "#ffc83d"),
    good: v("--good", "#3ecf8e"),
    bad: v("--bad", "#ff6b6b"),
    font: v("--font", "system-ui, sans-serif"),
  };
}

/** "#rrggbb" plus opacity, as rgba(). */
function alpha(hex: string, a: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = Number.parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

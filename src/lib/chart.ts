// Path: src/lib/chart.ts   Change type: NEW
// Geometry for the small line charts: where each point sits, and a tidy value axis.
// Pure arithmetic, so it can be tested without drawing anything.

import { dayDiff } from "./dates";

export interface ChartPoint {
  date: string;
  value: number;
}

export interface ChartLayout {
  width: number;
  height: number;
  /** The plot area inside the margins. */
  left: number;
  right: number;
  top: number;
  bottom: number;
  ticks: number[];
  xs: number[];
  ys: number[];
  /** The line through every point, as an SVG path. */
  path: string;
}

/** A step of 1, 2 or 5 times a power of ten that gives about `count` steps across `span`. */
export function niceStep(span: number, count = 3): number {
  const raw = span / count;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const unit = raw / power;
  const nice = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10;
  return nice * power;
}

/** Round axis values that enclose the data. A flat series still gets some room above and below. */
export function niceTicks(values: number[]): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.max(Math.abs(max) * 0.1, 1);
  const step = niceStep(span);
  const low = Math.floor((max === min ? min - span / 2 : min) / step) * step;
  const high = Math.ceil((max === min ? max + span / 2 : max) / step) * step;
  const ticks: number[] = [];
  for (let t = low; t <= high + step / 1000; t += step) ticks.push(Math.round(t * 1000) / 1000);
  return ticks;
}

/** Points must be in date order. Dates set the horizontal position, so gaps in logging show as gaps in time. */
export function layoutChart(points: ChartPoint[], width = 320, height = 150): ChartLayout {
  const left = 38, right = width - 12, top = 10, bottom = height - 22;
  const ticks = points.length ? niceTicks(points.map((p) => p.value)) : [0, 1];
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const days = points.length > 1 ? dayDiff(points[0].date, points[points.length - 1].date) : 0;
  const xs = points.map((p) => (days === 0 ? (left + right) / 2 : left + (dayDiff(points[0].date, p.date) / days) * (right - left)));
  const ys = points.map((p) => bottom - ((p.value - yMin) / (yMax - yMin)) * (bottom - top));
  const round = (n: number) => Math.round(n * 10) / 10;
  const path = points.map((_, i) => `${i === 0 ? "M" : "L"}${round(xs[i])} ${round(ys[i])}`).join(" ");
  return { width, height, left, right, top, bottom, ticks, xs: xs.map(round), ys: ys.map(round), path };
}

/** Where a value sits on the vertical axis of a layout. */
export function yFor(layout: ChartLayout, value: number): number {
  const yMin = layout.ticks[0];
  const yMax = layout.ticks[layout.ticks.length - 1];
  return Math.round((layout.bottom - ((value - yMin) / (yMax - yMin)) * (layout.bottom - layout.top)) * 10) / 10;
}

/** The point nearest a horizontal position, so the pointer only has to be close. */
export function nearestIndex(xs: number[], x: number): number {
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - x) < Math.abs(xs[best] - x)) best = i;
  return best;
}

// Path: src/components/TrendChart.tsx   Change type: NEW
// A small line chart of one measure over time. One line, one axis. The latest value is
// written out above the chart; pointing at, tapping or arrowing through the chart shows
// each value; "Show as a table" lists them all.
import { KeyboardEvent, PointerEvent, useMemo, useRef, useState } from "react";
import { ChartPoint, layoutChart, nearestIndex } from "../lib/chart";
import { fmtShortDate } from "../lib/dates";

interface Props {
  title: string;
  /** Written after each value, such as "bpm" or "lb". */
  unit: string;
  /** In date order. */
  points: ChartPoint[];
  decimals?: number;
  /** A line under the title saying what the measure is or which entries are shown. */
  note?: string;
}

export default function TrendChart({ title, unit, points, decimals = 0, note }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const layout = useMemo(() => layoutChart(points), [points]);
  const show = (value: number) => `${value.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${unit}`;
  const last = points[points.length - 1];

  if (points.length === 0) return null;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    setActive(nearestIndex(layout.xs, ((e.clientX - box.left) / box.width) * layout.width));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const from = active ?? points.length - 1;
    const to =
      e.key === "ArrowLeft" ? Math.max(0, active === null ? from : from - 1)
      : e.key === "ArrowRight" ? Math.min(points.length - 1, active === null ? from : from + 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? points.length - 1
      : null;
    if (e.key === "Escape") return setActive(null);
    if (to === null) return;
    e.preventDefault();
    setActive(to);
  };

  const first = points[0];
  const summary =
    points.length === 1
      ? `${title}: ${show(first.value)} on ${fmtShortDate(first.date)}. One entry so far.`
      : `${title}: ${show(first.value)} on ${fmtShortDate(first.date)}, ${show(last.value)} on ${fmtShortDate(last.date)}, across ${points.length} entries.`;
  const tipLeft = active === null ? 0 : (layout.xs[active] / layout.width) * 100;

  return (
    <figure className="chart card pad">
      <figcaption>
        <strong className="chart-title">{title}</strong>
        <span className="chart-latest">
          <strong>{show(last.value)}</strong> <span className="muted small">latest, {fmtShortDate(last.date)}</span>
        </span>
        {note && <span className="muted small chart-note">{note}</span>}
      </figcaption>

      {points.length === 1 ? (
        <p className="muted small">One entry so far. A line appears after the second.</p>
      ) : (
        <div
          className="chart-plot"
          tabIndex={0}
          role="group"
          aria-label={`${summary} Use the left and right arrow keys to read each value.`}
          onKeyDown={onKey}
          onBlur={() => setActive(null)}
        >
          <svg
            ref={svg}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            role="img"
            aria-label={summary}
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setActive(null)}
          >
            {layout.ticks.map((tick) => {
              const y = layout.bottom - ((tick - layout.ticks[0]) / (layout.ticks[layout.ticks.length - 1] - layout.ticks[0])) * (layout.bottom - layout.top);
              return (
                <g key={tick}>
                  <line className="chart-grid" x1={layout.left} x2={layout.right} y1={y} y2={y} />
                  <text className="chart-axis" x={layout.left - 6} y={y + 3.5} textAnchor="end">
                    {Number.isInteger(tick) ? tick : tick.toFixed(1)}
                  </text>
                </g>
              );
            })}
            <text className="chart-axis" x={layout.left} y={layout.height - 5} textAnchor="start">
              {fmtShortDate(first.date)}
            </text>
            <text className="chart-axis" x={layout.right} y={layout.height - 5} textAnchor="end">
              {fmtShortDate(last.date)}
            </text>
            {active !== null && <line className="chart-cross" x1={layout.xs[active]} x2={layout.xs[active]} y1={layout.top} y2={layout.bottom} />}
            <path className="chart-line" d={layout.path} />
            {points.length <= 40 &&
              points.map((p, i) => <circle key={`${p.date}-${i}`} className="chart-dot" cx={layout.xs[i]} cy={layout.ys[i]} r={i === active ? 5 : 4} />)}
            {points.length > 40 && <circle className="chart-dot" cx={layout.xs[points.length - 1]} cy={layout.ys[points.length - 1]} r={4} />}
            {points.length > 40 && active !== null && <circle className="chart-dot" cx={layout.xs[active]} cy={layout.ys[active]} r={5} />}
          </svg>
          {active !== null && (
            <div className={`chart-tip${tipLeft > 70 ? " left" : ""}`} style={{ left: `${tipLeft}%` }} role="status">
              <strong>{show(points[active].value)}</strong>
              <span>{fmtShortDate(points[active].date)}</span>
            </div>
          )}
        </div>
      )}

      {points.length > 1 && (
        <details className="chart-table no-print">
          <summary>Show as a table</summary>
          <table className="report-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">{title}</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p, i) => (
                <tr key={`${p.date}-${i}`}>
                  <th scope="row">{fmtShortDate(p.date)}</th>
                  <td>{show(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </figure>
  );
}

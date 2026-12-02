"use client";

import { useMemo } from "react";
import { useOptionalDashboardData } from "../DashboardDataContext";
import { isIsoDate, resolveColor, shortDate } from "../format";
import { EmptyState, useFormats } from "./shared";

/**
 * Position of `value` on the colour scale: 0..1 (sequential, min → max) or
 * -1..1 (diverging, signed distance to `mid`, default the middle of the domain).
 */
export function cellIntensity(value, axes, scale) {
  const min = axes?.min ?? value;
  const max = axes?.max ?? value;
  if (value == null || min == null || max == null) return 0;
  const clamp = (t) => Math.max(-1, Math.min(1, t));
  if (scale?.scheme === "diverging") {
    const mid = axes?.mid ?? (min + max) / 2;
    const span = value >= mid ? max - mid : mid - min;
    return span > 0 ? clamp((value - mid) / span) : 0;
  }
  if (max === min) return 1;
  return Math.max(0, clamp((value - min) / (max - min)));
}

/** Hue of the high end (and of the low end, for a diverging scale). */
function hues(scale) {
  const higher = scale?.higher_is || "neutral";
  if (higher === "bad") return { hi: "var(--v2-bad)", lo: "var(--v2-good)" };
  if (higher === "good") return { hi: "var(--v2-good)", lo: "var(--v2-bad)" };
  return { hi: "var(--v2-accent)", lo: "var(--v2-warn)" };
}

const mix = (color, pct) => `color-mix(in srgb, ${color} ${Math.round(pct)}%, transparent)`;

/** Background of a cell: status colour when the engine gave one, else the gradient. */
function cellBackground(row, axes, scale) {
  if (row.color) return mix(resolveColor(row.color), 70);
  const t = cellIntensity(row.value, axes, scale);
  const { hi, lo } = hues(scale);
  return mix(t < 0 ? lo : hi, 12 + 78 * Math.abs(t));
}

function axisText(v, locale) {
  if (v == null || v === "") return "—";
  return isIsoDate(v) ? shortDate(v, locale) : String(v);
}

/**
 * x × y grid of one measure: a table whose cells are coloured on their
 * background (gradient between the domain bounds, or the threshold status).
 * Only the categories the engine returns are drawn — no empty columns.
 */
export default function HeatmapVisual({ visual, result }) {
  const ctx = useOptionalDashboardData();
  const formats = useFormats(visual);
  const { locale } = formats;
  const axes = result?.heatmap || {};
  const xs = axes.x_values || [];
  const ys = axes.y_values || [];
  const scale = visual.color_scale || null;
  const showValues = visual.show_values !== false;
  const measureKey = visual.series?.[0]?.key;

  const byCell = useMemo(() => {
    const m = new Map();
    for (const r of result?.rows || []) m.set(`${r.y}\u0000${r.x}`, r);
    return m;
  }, [result]);

  const clickEntries = Object.entries(visual.click_filters || {});
  const clickable = Boolean(ctx?.crossFilter) && clickEntries.length > 0;
  const onCell = (row) => {
    if (!clickable) return;
    for (const [filterId, field] of clickEntries) {
      const value = field === visual.y ? row.y : field === visual.x ? row.x : null;
      if (value != null) ctx.crossFilter(filterId, value);
    }
  };

  if (xs.length === 0 || ys.length === 0) return <EmptyState>—</EmptyState>;

  const fmt = (v) => (v == null ? "—" : formats.value(measureKey, v));
  const legend = `linear-gradient(to right, ${cellBackground({ value: axes.min }, axes, scale)}, ${cellBackground({ value: axes.max }, axes, scale)})`;

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5">
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="border-separate text-xs" style={{ borderSpacing: 2 }}>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 top-0 z-20 th-bg-surface" />
              {xs.map((x) => (
                <th
                  key={String(x)}
                  scope="col"
                  className="sticky top-0 z-10 th-bg-surface px-1.5 py-1 text-center font-semibold th-text-muted whitespace-nowrap"
                >
                  {axisText(x, locale)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ys.map((y) => (
              <tr key={String(y)}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 th-bg-surface pr-2 text-left font-medium th-text-secondary whitespace-nowrap"
                >
                  {axisText(y, locale)}
                </th>
                {xs.map((x) => {
                  const row = byCell.get(`${y}\u0000${x}`);
                  const id = `heat-${y}-${x}`;
                  if (!row || row.value == null) {
                    return (
                      <td key={String(x)} data-testid={id} className="min-w-12 px-1.5 py-1 text-center th-text-faint">
                        —
                      </td>
                    );
                  }
                  const text = row.label ?? fmt(row.value);
                  const strong = !row.color && Math.abs(cellIntensity(row.value, axes, scale)) > 0.6;
                  return (
                    <td
                      key={String(x)}
                      data-testid={id}
                      title={`${axisText(y, locale)} × ${axisText(x, locale)} : ${text}`}
                      onClick={clickable ? () => onCell(row) : undefined}
                      className={`bi-v2-num min-w-12 rounded px-1.5 py-1 text-center font-semibold ${clickable ? "cursor-pointer hover:outline hover:outline-1" : ""}`}
                      style={{ background: cellBackground(row, axes, scale), color: strong ? "#fff" : "var(--foreground)" }}
                    >
                      {showValues ? text : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {axes.min != null && axes.max != null && (
        <div data-testid="heat-legend" className="flex items-center gap-2 text-[11px] th-text-muted">
          <span className="bi-v2-num">{fmt(axes.min)}</span>
          <span aria-hidden="true" className="h-2 w-32 rounded" style={{ background: legend }} />
          <span className="bi-v2-num">{fmt(axes.max)}</span>
        </div>
      )}
    </div>
  );
}

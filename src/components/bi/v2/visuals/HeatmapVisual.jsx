"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useOptionalDashboardData } from "../DashboardDataContext";
import { isIsoDate, resolveColor, shortDate } from "../format";
import { EmptyState, useFormats } from "./shared";
import { usedStatuses, useStatusItems, WithLegend } from "./ChartLegend";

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

const PALE = "var(--bg-dropdown, #ffffff)";
const mix = (a, pct, b) => `color-mix(in srgb, ${a} ${Math.round(pct)}%, ${b})`;

/**
 * Opaque colour at intensity `t`. `higher_is` bad: good → warn → bad (risk
 * matrix); good: the reverse; neutral: pale → accent. Diverging: the low hue
 * below `mid`, the high hue above, pale at `mid`.
 */
export function rampColor(t, scale) {
  const higher = scale?.higher_is || "neutral";
  const hi = higher === "good" ? "var(--v2-good)" : higher === "bad" ? "var(--v2-bad)" : "var(--v2-accent)";
  const lo = higher === "good" ? "var(--v2-bad)" : higher === "bad" ? "var(--v2-good)" : "var(--v2-warn)";
  if (scale?.scheme === "diverging") {
    return t < 0 ? mix(lo, 100 * -t, PALE) : mix(hi, 100 * t, PALE);
  }
  if (higher === "neutral") return mix(hi, 12 + 88 * t, PALE);
  return t <= 0.5 ? mix("var(--v2-warn)", 200 * t, lo) : mix(hi, 200 * (t - 0.5), "var(--v2-warn)");
}

/** Readable text on a cell of intensity `t`. */
function inkOn(t, scale) {
  const a = Math.abs(t);
  if (scale?.scheme !== "diverging" && (scale?.higher_is === "bad" || scale?.higher_is === "good")) {
    return a < 0.3 || a > 0.7 ? "#ffffff" : "#1f2937";
  }
  return a > 0.55 ? "#ffffff" : "var(--foreground)";
}

function axisText(v, locale) {
  if (v == null || v === "") return "";
  return isIsoDate(v) ? shortDate(v, locale) : String(v);
}

/** Width and height of an element, followed when it is resized. */
function useSize(fallback) {
  const ref = useRef(null);
  const [size, setSize] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0) setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

const FONT = 11;
const CHAR = 6.2; // average glyph width at 11 px
const BAR = { gap: 16, width: 12, text: 64 };

/**
 * Heatmap chart: an x × y matrix of contiguous rectangles coloured on a
 * scale (or by threshold status), with titled axes, a colour bar and a
 * tooltip. Only the categories the engine returns are drawn, and an empty
 * pair draws nothing.
 */
export default function HeatmapVisual({ visual, result }) {
  const ctx = useOptionalDashboardData();
  const formats = useFormats(visual);
  const { locale } = formats;
  const gradientId = `heat-grad-${useId().replace(/:/g, "")}`;
  const [ref, size] = useSize({ w: 640, h: 0 });
  const [hover, setHover] = useState(null);

  const axes = result?.heatmap || {};
  const xs = axes.x_values || [];
  const ys = axes.y_values || [];
  const scale = visual.color_scale || null;
  const showValues = visual.show_values !== false;
  const measureKey = visual.series?.[0]?.key;
  const xTitle = axes.x_label || visual.x;
  const yTitle = axes.y_label || visual.y;
  const valueTitle = axes.value_label || visual.series?.[0]?.label || measureKey || "";

  const cells = (result?.rows || []).filter((r) => r.value != null);
  const statusItems = useStatusItems(usedStatuses(cells));

  const clickEntries = Object.entries(visual.click_filters || {});
  const clickable = Boolean(ctx?.crossFilter) && clickEntries.length > 0;
  const onCell = (row) => {
    if (!clickable) return;
    for (const [filterId, field] of clickEntries) {
      const value = field === visual.y ? row.y : field === visual.x ? row.x : null;
      if (value != null) ctx.crossFilter(filterId, value);
    }
  };

  const layout = (() => {
    const longest = (vals) => Math.max(1, ...vals.map((v) => axisText(v, locale).length));
    const yTickW = Math.min(180, longest(ys) * CHAR + 8);
    const left = yTickW + 22;
    const right = BAR.gap + BAR.width + BAR.text;
    const cellW = Math.max(8, (size.w - left - right) / Math.max(1, xs.length));
    const xLong = longest(xs) * CHAR;
    const rotate = xLong > cellW - 4;
    const xTickH = rotate ? Math.min(140, xLong * 0.72 + 10) : FONT + 8;
    const top = 8;
    const bottom = xTickH + 22;
    const room = size.h > 0 ? (size.h - top - bottom) / Math.max(1, ys.length) : 26;
    const cellH = Math.max(14, Math.min(40, room));
    return {
      left,
      top,
      cellW,
      cellH,
      rotate,
      yTickW,
      plotW: cellW * xs.length,
      plotH: cellH * ys.length,
      width: left + cellW * xs.length + right,
      height: top + cellH * ys.length + bottom,
    };
  })();

  if (xs.length === 0 || ys.length === 0) return <EmptyState>—</EmptyState>;

  const fmt = (v) => (v == null ? "" : formats.value(measureKey, v));
  const xIndex = new Map(xs.map((x, i) => [String(x), i]));
  const yIndex = new Map(ys.map((y, i) => [String(y), i]));
  const { left, top, cellW, cellH, plotW, plotH } = layout;
  const valueFont = Math.min(FONT, cellH * 0.5);
  const valuesFit = showValues && cellW >= 26 && cellH >= 14;
  const barX = left + plotW + BAR.gap;
  const stops = [0, 0.25, 0.5, 0.75, 1];
  const diverging = scale?.scheme === "diverging";

  const tip = hover && (
    <div
      role="tooltip"
      className="bi-v2-num pointer-events-none absolute z-20 rounded-lg border px-3 py-2 text-xs shadow-xl"
      style={{
        left: Math.min(hover.px + 12, Math.max(0, layout.width - 180)),
        top: hover.py + 12,
        borderColor: "var(--border)",
        background: "var(--bg-dropdown)",
        color: "var(--foreground)",
      }}
    >
      <div>
        <span className="th-text-muted">{yTitle} : </span>
        <span className="font-semibold">{axisText(hover.row.y, locale)}</span>
      </div>
      <div>
        <span className="th-text-muted">{xTitle} : </span>
        <span className="font-semibold">{axisText(hover.row.x, locale)}</span>
      </div>
      <div>
        <span className="th-text-muted">{valueTitle} : </span>
        <span className="font-semibold">{hover.row.label ?? fmt(hover.row.value)}</span>
      </div>
    </div>
  );

  return (
    <WithLegend items={statusItems}>
    <div ref={ref} className="relative h-full min-h-0 w-full overflow-auto">
      <svg
        role="img"
        aria-label={`${valueTitle} — ${yTitle} × ${xTitle}`}
        width={layout.width}
        height={layout.height}
        style={{ display: "block", fontSize: FONT }}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="1" x2="0" y2="0">
            {stops.map((s) => (
              <stop key={s} offset={s} style={{ stopColor: rampColor(diverging ? 2 * s - 1 : s, scale) }} />
            ))}
          </linearGradient>
        </defs>

        {/* plot area: an empty pair shows this neutral background */}
        <rect x={left} y={top} width={plotW} height={plotH} fill="var(--v2-grid)" />

        {cells.map((row) => {
          const xi = xIndex.get(String(row.x));
          const yi = yIndex.get(String(row.y));
          if (xi == null || yi == null) return null;
          const t = cellIntensity(row.value, axes, scale);
          const fill = row.color ? resolveColor(row.color) : rampColor(t, scale);
          const x = left + xi * cellW;
          const y = top + yi * cellH;
          const id = `${row.y}-${row.x}`;
          return (
            <g key={id}>
              <rect
                data-testid={`heat-${id}`}
                x={x}
                y={y}
                width={cellW}
                height={cellH}
                style={{ fill, stroke: "var(--v2-grid)", strokeWidth: 0.5, cursor: clickable ? "pointer" : "default" }}
                onMouseEnter={(e) => {
                  const r = ref.current?.getBoundingClientRect();
                  setHover({ row, px: r ? e.clientX - r.left : x, py: r ? e.clientY - r.top : y });
                }}
                onMouseMove={(e) => {
                  const r = ref.current?.getBoundingClientRect();
                  if (r) setHover({ row, px: e.clientX - r.left, py: e.clientY - r.top });
                }}
                onMouseLeave={() => setHover(null)}
                onClick={clickable ? () => onCell(row) : undefined}
              >
                <title>{`${axisText(row.y, locale)} × ${axisText(row.x, locale)} : ${row.label ?? fmt(row.value)}`}</title>
              </rect>
              {valuesFit && (
                <text
                  data-testid={`heat-val-${id}`}
                  x={x + cellW / 2}
                  y={y + cellH / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="bi-v2-num"
                  pointerEvents="none"
                  style={{ fontSize: valueFont, fontWeight: 600, fill: row.color ? "#ffffff" : inkOn(t, scale) }}
                >
                  {row.label ?? fmt(row.value)}
                </text>
              )}
            </g>
          );
        })}

        {/* y axis */}
        <line x1={left} y1={top} x2={left} y2={top + plotH} style={{ stroke: "var(--border)" }} />
        {ys.map((y, i) => (
          <text
            key={String(y)}
            data-testid="heat-ytick"
            x={left - 6}
            y={top + i * cellH + cellH / 2}
            textAnchor="end"
            dominantBaseline="central"
            style={{ fill: "var(--text-secondary)" }}
          >
            {axisText(y, locale)}
          </text>
        ))}
        <text
          data-testid="heat-y-title"
          transform={`translate(10 ${top + plotH / 2}) rotate(-90)`}
          textAnchor="middle"
          style={{ fill: "var(--text-secondary)", fontWeight: 600 }}
        >
          {yTitle}
        </text>

        {/* x axis */}
        <line x1={left} y1={top + plotH} x2={left + plotW} y2={top + plotH} style={{ stroke: "var(--border)" }} />
        {xs.map((x, i) => {
          const cx = left + i * cellW + cellW / 2;
          const cy = top + plotH + 6;
          return (
            <text
              key={String(x)}
              data-testid="heat-xtick"
              x={layout.rotate ? 0 : cx}
              y={layout.rotate ? 0 : cy}
              transform={layout.rotate ? `translate(${cx} ${cy}) rotate(-45)` : undefined}
              textAnchor={layout.rotate ? "end" : "middle"}
              dominantBaseline="hanging"
              style={{ fill: "var(--text-secondary)" }}
            >
              {axisText(x, locale)}
            </text>
          );
        })}
        <text
          data-testid="heat-x-title"
          x={left + plotW / 2}
          y={layout.height - 6}
          textAnchor="middle"
          style={{ fill: "var(--text-secondary)", fontWeight: 600 }}
        >
          {xTitle}
        </text>

        {/* colour bar */}
        {axes.min != null && axes.max != null && (
          <g data-testid="heat-legend">
            <rect x={barX} y={top} width={BAR.width} height={plotH} fill={`url(#${gradientId})`} />
            <text x={barX + BAR.width + 4} y={top} dominantBaseline="hanging" className="bi-v2-num" style={{ fill: "var(--text-secondary)" }}>
              {fmt(axes.max)}
            </text>
            <text x={barX + BAR.width + 4} y={top + plotH} className="bi-v2-num" style={{ fill: "var(--text-secondary)" }}>
              {fmt(axes.min)}
            </text>
            <text
              transform={`translate(${barX + BAR.width + BAR.text - 6} ${top + plotH / 2}) rotate(-90)`}
              textAnchor="middle"
              style={{ fill: "var(--text-secondary)" }}
            >
              {valueTitle}
            </text>
          </g>
        )}
      </svg>
      {tip}
    </div>
    </WithLegend>
  );
}

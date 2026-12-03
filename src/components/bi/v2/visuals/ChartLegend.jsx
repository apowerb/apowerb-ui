"use client";

import { useDashboardLocale } from "../DashboardDataContext";

const STATUSES = ["good", "warn", "bad"];

/** Legend entries of the series: colour, label and mark shape. */
export function seriesItems(series) {
  return (series || []).map((s) => ({
    key: `s-${s.key}`,
    color: s.stroke,
    label: s.label || s.key,
    shape: s.mark === "line" ? "line" : "square",
    dashed: Boolean(s.dash),
  }));
}

/**
 * Threshold statuses used on the marks: `_color_<key>` on chart rows, or
 * `color` on heatmap cells. Only the semantic ones (good, warn, bad) are
 * explained; a raw hex colour has no meaning to show.
 */
export function usedStatuses(rows, keys = null) {
  const seen = new Set();
  for (const row of rows || []) {
    const values = keys ? keys.map((k) => row?.[`_color_${k}`]) : [row?.color];
    for (const v of values) if (STATUSES.includes(v)) seen.add(v);
  }
  return STATUSES.filter((s) => seen.has(s));
}

/**
 * Legend texts in the dashboard's language, like its titles and series labels:
 * a French dashboard opened in an English UI keeps a French legend.
 */
export const LEGEND_TEXT = {
  fr: { good: "Dans l'objectif", warn: "À surveiller", bad: "Hors seuil", total: "Total", increase: "Hausse", decrease: "Baisse" },
  en: { good: "On target", warn: "To watch", bad: "Off threshold", total: "Total", increase: "Increase", decrease: "Decrease" },
};

/** `key => text` in the dashboard's language (English when the language is unknown). */
export function useLegendText() {
  const texts = LEGEND_TEXT[useDashboardLocale()] || LEGEND_TEXT.en;
  return (key) => texts[key];
}

/** Legend entries of the statuses, with their meaning. */
export function useStatusItems(statuses) {
  const text = useLegendText();
  return statuses.map((s) => ({ key: `st-${s}`, color: `var(--v2-${s})`, label: text(s), shape: "square" }));
}

function Swatch({ item }) {
  if (item.shape === "line") {
    return (
      <svg aria-hidden="true" width="16" height="8" className="shrink-0">
        <line
          x1="1"
          y1="4"
          x2="15"
          y2="4"
          style={{ stroke: item.color, strokeWidth: 2, strokeDasharray: item.dashed ? "4 2" : undefined }}
        />
      </svg>
    );
  }
  return <span aria-hidden="true" className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: item.color }} />;
}

/** One line of legend entries above a chart, so every colour can be read. */
export function ChartLegend({ items }) {
  if (!items || items.length === 0) return null;
  return (
    <ul data-testid="chart-legend" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-1 text-[11px] th-text-secondary">
      {items.map((item) => (
        <li key={item.key} data-testid="legend-item" className="flex items-center gap-1.5">
          <Swatch item={item} />
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** A chart with its legend on top; the chart takes the rest of the height. */
export function WithLegend({ items, children }) {
  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <ChartLegend items={items} />
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}

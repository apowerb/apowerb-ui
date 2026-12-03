"use client";

import { ResponsiveContainer } from "recharts";
import { useDashboardLocale, useOptionalDashboardData } from "../DashboardDataContext";
import { compact, formatFull, isIsoDate, longDate, tickByKind, xTick } from "../format";

export const AXIS = {
  tick: { fill: "var(--text-secondary)", fontSize: 11 },
  axisLine: { stroke: "var(--border)" },
  tickLine: false,
};
export const GRID = {
  strokeDasharray: "3 3",
  stroke: "var(--v2-grid)",
  vertical: false,
};
export const MARGIN = { top: 16, right: 8, bottom: 0, left: 0 };
/** Room on the right for reference-line labels. */
export const marginFor = (result) =>
  (result?.reference_lines || []).some((l) => l?.label) ? { ...MARGIN, right: 72 } : MARGIN;

/** Axis title naming what the value axis measures: the series labels, without repeats. */
export const measureTitle = (series = []) =>
  [...new Set(series.map((s) => s.label || s.key).filter(Boolean))].join(" / ");

/** Extra room an axis needs for its title. */
export const TITLE_ROOM = 16;

/**
 * Recharts `label` for an axis title: rotated along a Y axis (reading upwards on the
 * left, downwards on the right), flat under an X axis. Nothing when there is no text.
 */
export function axisTitle(text, side = "left") {
  if (!text) return undefined;
  const style = { textAnchor: "middle", fill: "var(--text-muted)", fontSize: 11 };
  if (side === "bottom") return { value: text, position: "insideBottom", offset: 0, style };
  const right = side === "right";
  return { value: text, angle: right ? 90 : -90, position: right ? "insideRight" : "insideLeft", offset: 4, style };
}

/** Fills its parent; recharts needs a sized box. */
export function ChartBox({ children, minHeight = 120 }) {
  return (
    <div className="h-full w-full min-w-0" style={{ minHeight }}>
      <ResponsiveContainer width="100%" height="100%" minHeight={minHeight}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}

/** Tooltip using the series labels (not raw column names) and the dashboard language. */
export function VisualTooltip({ active, payload, label, labels = {}, fmt }) {
  const locale = useDashboardLocale();
  if (!active || !payload || payload.length === 0) return null;
  const rows = payload.filter((p) => p && p.value != null && !String(p.dataKey).startsWith("_"));
  if (rows.length === 0) return null;
  return (
    <div
      role="tooltip"
      className="bi-v2-num rounded-lg border px-3 py-2 text-xs shadow-xl"
      style={{
        borderColor: "var(--border)",
        background: "var(--bg-dropdown)",
        color: "var(--foreground)",
      }}
    >
      {label != null && label !== "" && (
        <div className="mb-1.5 font-semibold">{isIsoDate(label) ? longDate(label, locale) : xTick(label, locale)}</div>
      )}
      <div className="flex flex-col gap-1">
        {rows.map((p, i) => {
          const key = String(p.dataKey);
          return (
            <div key={`${key}-${i}`} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ background: p.color || p.fill || p.stroke }}
              />
              <span style={{ color: "var(--text-secondary)" }}>{labels[key] || p.name || key}</span>
              <span className="ml-auto pl-3 font-semibold">
                {fmt ? fmt(key, p.value) : formatFull(p.value, null, locale)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Click handler for a visual: maps a clicked row to the filters declared in
 * `visual.click_filters` ({filterId: field}).
 */
export function useRowClick(visual) {
  const ctx = useOptionalDashboardData();
  const entries = Object.entries(visual?.click_filters || {});
  if (!ctx || entries.length === 0) return null;
  const { crossFilter } = ctx;
  return (row) => {
    if (!row) return;
    for (const [filterId, field] of entries) {
      const value = row[field] ?? row[visual.x];
      if (value != null) crossFilter(filterId, value);
    }
  };
}

/** Value of the first click-filter currently applied (to dim other marks). */
export function useActiveClickValue(visual) {
  const ctx = useOptionalDashboardData();
  const first = Object.keys(visual?.click_filters || {})[0];
  if (!ctx || !first) return null;
  const v = ctx.values[first];
  if (v == null) return null;
  return Array.isArray(v) ? (v.length === 1 ? String(v[0]) : null) : String(v);
}

export function EmptyState({ children }) {
  return (
    <div className="flex h-full min-h-16 items-center justify-center text-xs th-text-faint">
      {children}
    </div>
  );
}

/**
 * Number formatting of a visual's series: the measure's own format (percent,
 * weeks, ...) when the dashboard declares one, compact otherwise.
 */
export function useFormats(visual) {
  const ctx = useOptionalDashboardData();
  const locale = useDashboardLocale();
  const source = ctx?.dashboard?.sources?.find((s) => s.name === visual?.source);
  const fields = ctx?.data?.sources?.[visual?.source]?.fields;
  const kind = (key) =>
    source?.measures?.find((m) => m.name === key)?.format ||
    fields?.find((f) => f.name === key)?.format ||
    null;
  return {
    kind,
    value: (key, v) => formatFull(v, kind(key), locale),
    tick: (key) => tickByKind(kind(key), locale),
    xTick: (v) => xTick(v, locale),
    compact: (v) => compact(v, locale),
    locale,
  };
}

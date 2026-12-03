import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import BarVisual from "../visuals/BarVisual";
import ComboChart from "../visuals/ComboChart";
import DivergingBar from "../visuals/DivergingBar";
import Waterfall from "../visuals/Waterfall";
import HeatmapVisual from "../visuals/HeatmapVisual";
import { usedStatuses } from "../visuals/ChartLegend";
import { Ctx } from "./testUtils";

vi.mock("recharts", async (orig) => (await import("./testUtils")).sizedRecharts(orig));

const draw = (el) => render(<Ctx value={{ data: { components: {} }, loading: false }}>{el}</Ctx>);
const legendTexts = () => within(screen.getByTestId("chart-legend")).getAllByTestId("legend-item").map((i) => i.textContent);

const rows = [
  { semaine: "2026-01-05", ventes: 10 },
  { semaine: "2026-01-12", ventes: 12 },
];

describe("every chart has a legend", () => {
  it("bars: the series, even when there is only one", () => {
    draw(<BarVisual visual={{ type: "bar", x: "semaine", series: [{ key: "ventes", label: "Ventes" }] }} result={{ rows }} />);
    expect(legendTexts()).toEqual(["Ventes"]);
  });

  it("bars coloured by thresholds: the meaning of each colour used", () => {
    const coloured = [
      { semaine: "a", taux: 0.01, _color_taux: "good" },
      { semaine: "b", taux: 0.09, _color_taux: "bad" },
    ];
    draw(<BarVisual visual={{ type: "bar", x: "semaine", series: [{ key: "taux", label: "Taux" }] }} result={{ rows: coloured }} />);
    const texts = legendTexts();
    expect(texts[0]).toBe("Taux");
    expect(texts).toHaveLength(3); // series + good + bad, no warn (not used)
  });

  it("line, single series: the series with a line swatch", () => {
    draw(<ComboChart visual={{ type: "line", x: "semaine", series: [{ key: "ventes", label: "Ventes" }] }} result={{ rows }} defaultMark="line" />);
    expect(legendTexts()).toEqual(["Ventes"]);
    expect(screen.getByTestId("legend-item").querySelector("line")).not.toBeNull();
  });

  it("combo: one entry per series", () => {
    const visual = {
      type: "combo",
      x: "semaine",
      series: [
        { key: "ventes", label: "Ventes", mark: "bar" },
        { key: "prev", label: "Prévu", mark: "line" },
      ],
    };
    draw(<ComboChart visual={visual} result={{ rows: rows.map((r) => ({ ...r, prev: 11 })) }} />);
    expect(legendTexts()).toEqual(["Ventes", "Prévu"]);
  });

  it("diverging bars: what the two colours mean", () => {
    const data = [
      { x: "a", ecart: 3 },
      { x: "b", ecart: -2 },
    ];
    draw(<DivergingBar visual={{ type: "diverging_bar", x: "x", series: [{ key: "ecart", label: "Écart" }] }} result={{ rows: data }} />);
    const texts = legendTexts();
    expect(texts).toHaveLength(2);
    expect(texts.every((t) => t.includes("Écart"))).toBe(true);
  });

  it("waterfall: the kinds of steps drawn", () => {
    const steps = [
      { label: "Début", value: 10, kind: "start" },
      { label: "Ventes", value: 5, kind: "increase" },
      { label: "Retours", value: -2, kind: "decrease" },
      { label: "Fin", value: 13, kind: "end" },
    ];
    draw(<Waterfall result={{ rows: steps }} />);
    expect(legendTexts()).toHaveLength(3);
  });

  it("heatmap: the colour bar, plus the status meanings when cells use them", () => {
    const result = {
      rows: [
        { x: "W1", y: "P1", value: 1, label: "1", color: "bad" },
        { x: "W2", y: "P1", value: 2, label: "2" },
      ],
      heatmap: { x_values: ["W1", "W2"], y_values: ["P1"], min: 1, max: 2 },
    };
    draw(<HeatmapVisual visual={{ type: "heatmap", x: "a", y: "p", series: [{ key: "v" }] }} result={result} />);
    expect(screen.getByTestId("heat-legend")).toBeInTheDocument();
    expect(legendTexts()).toHaveLength(1);
  });
});

describe("usedStatuses", () => {
  it("keeps only good/warn/bad, in that order", () => {
    expect(usedStatuses([{ _color_v: "bad" }, { _color_v: "#ff0000" }, { _color_v: "good" }], ["v"])).toEqual(["good", "bad"]);
    expect(usedStatuses([{ color: "warn" }])).toEqual(["warn"]);
  });
});

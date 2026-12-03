import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import BarVisual from "../visuals/BarVisual";
import ComboChart from "../visuals/ComboChart";
import DivergingBar from "../visuals/DivergingBar";
import { axisTitle, measureTitle } from "../visuals/shared";
import { Ctx } from "./testUtils";

vi.mock("recharts", async (orig) => (await import("./testUtils")).sizedRecharts(orig));

const draw = (el) => render(<Ctx value={{ data: { components: {} }, loading: false }}>{el}</Ctx>);
// Recharts 3 draws axis labels in a z-index layer, not inside the axis group: tell them
// apart by their rotation (-90: left Y axis, 90: right Y axis, none: X axis).
const ROT = { yAxis: "-90", yAxisRight: "90", xAxis: "0" };
const titleOn = (container, axis) =>
  [...container.querySelectorAll(".recharts-label")]
    .filter((t) => (/rotate\((-?90)/.exec(t.getAttribute("transform") || "")?.[1] ?? "0") === ROT[axis])
    .map((t) => t.textContent);

const rows = [
  { semaine: "2026-01-05", ventes: 10, taux: 0.1 },
  { semaine: "2026-01-12", ventes: 12, taux: 0.2 },
];

describe("value axes are titled with the measure", () => {
  it("vertical bars: the Y axis says what is measured", () => {
    const { container } = draw(
      <BarVisual visual={{ type: "bar", x: "semaine", series: [{ key: "ventes", label: "Ventes" }] }} result={{ rows }} />,
    );
    expect(titleOn(container, "yAxis")).toEqual(["Ventes"]);
  });

  it("horizontal bars: the value axis (X) carries the title", () => {
    const { container } = draw(
      <BarVisual
        visual={{ type: "hbar", x: "semaine", series: [{ key: "ventes", label: "Ventes" }] }}
        result={{ rows }}
        horizontal
      />,
    );
    expect(titleOn(container, "xAxis")).toEqual(["Ventes"]);
    expect(titleOn(container, "yAxis")).toEqual([]);
  });

  it("combo on two axes: each side is titled with its own series", () => {
    const visual = {
      type: "combo",
      x: "semaine",
      series: [
        { key: "ventes", label: "Ventes", mark: "bar" },
        { key: "taux", label: "Taux", mark: "line", axis: "right" },
      ],
    };
    const { container } = draw(<ComboChart visual={visual} result={{ rows }} />);
    expect(titleOn(container, "yAxis")).toEqual(["Ventes"]);
    expect(titleOn(container, "yAxisRight")).toEqual(["Taux"]);
  });

  it("line with several series on one axis: their labels joined", () => {
    const visual = {
      type: "line",
      x: "semaine",
      series: [
        { key: "ventes", label: "Ventes" },
        { key: "taux", label: "Prévu" },
      ],
    };
    const { container } = draw(<ComboChart visual={visual} result={{ rows }} defaultMark="line" />);
    expect(titleOn(container, "yAxis")).toEqual(["Ventes / Prévu"]);
  });

  it("diverging bars: the Y axis is titled", () => {
    const data = [
      { x: "a", ecart: 3 },
      { x: "b", ecart: -2 },
    ];
    const { container } = draw(
      <DivergingBar visual={{ type: "diverging_bar", x: "x", series: [{ key: "ecart", label: "Écart" }] }} result={{ rows: data }} />,
    );
    expect(titleOn(container, "yAxis")).toEqual(["Écart"]);
  });
});

describe("helpers", () => {
  it("measureTitle dedupes labels and falls back to the key", () => {
    expect(measureTitle([{ key: "a", label: "A" }, { key: "b" }, { key: "c", label: "A" }])).toBe("A / b");
    expect(measureTitle([])).toBe("");
  });

  it("axisTitle: nothing without text, rotated the right way per side", () => {
    expect(axisTitle("")).toBeUndefined();
    expect(axisTitle("V").angle).toBe(-90);
    expect(axisTitle("V", "right").angle).toBe(90);
    expect(axisTitle("V", "bottom").angle).toBeUndefined();
  });
});

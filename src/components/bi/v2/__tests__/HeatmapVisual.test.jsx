import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import HeatmapVisual, { cellIntensity, rampColor } from "../visuals/HeatmapVisual";
import { Ctx } from "./testUtils";

const visual = { type: "heatmap", source: "prod", x: "atelier", y: "produit", series: [{ key: "rebuts" }] };
const result = {
  type: "heatmap",
  rows: [
    { x: "W1", y: "P1", value: 80, label: "80" },
    { x: "W2", y: "P1", value: 8, label: "8" },
    { x: "W3", y: "P2", value: 40, label: "40", color: "bad" },
  ],
  heatmap: {
    x_values: ["W1", "W2", "W3"],
    y_values: ["P1", "P2"],
    min: 8,
    max: 80,
    x_label: "Atelier",
    y_label: "Produit",
    value_label: "Pièces rebutées",
  },
  meta: {},
};

function renderMap(v = visual, r = result, ctx = { data: { components: {} }, loading: false }) {
  return render(
    <Ctx value={ctx}>
      <HeatmapVisual visual={v} result={r} />
    </Ctx>,
  );
}

const box = (el) => ({
  x: Number(el.getAttribute("x")),
  y: Number(el.getAttribute("y")),
  w: Number(el.getAttribute("width")),
  h: Number(el.getAttribute("height")),
});

describe("HeatmapVisual", () => {
  it("is a chart (svg), not a table", () => {
    renderMap();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("img", { name: /Pièces rebutées/ }).tagName.toLowerCase()).toBe("svg");
  });

  it("draws one rectangle per non-empty cell; an absent cell draws nothing (no dash)", () => {
    renderMap();
    expect(screen.getByTestId("heat-P1-W1").tagName.toLowerCase()).toBe("rect");
    expect(screen.queryByTestId("heat-P2-W1")).toBeNull();
    expect(screen.getByRole("img").textContent).not.toContain("—");
  });

  it("cells are contiguous: same size, side by side, no rounded corners", () => {
    renderMap();
    const a = box(screen.getByTestId("heat-P1-W1"));
    const b = box(screen.getByTestId("heat-P1-W2"));
    const c = box(screen.getByTestId("heat-P2-W3"));
    expect(b.x).toBeCloseTo(a.x + a.w);
    expect(b.y).toBe(a.y);
    expect(c.y).toBeCloseTo(a.y + a.h);
    expect(c.x).toBeCloseTo(a.x + 2 * a.w);
    expect(screen.getByTestId("heat-P1-W1").getAttribute("rx")).toBeNull();
  });

  it("labels the axes with the categories in order and titles them", () => {
    renderMap();
    expect(screen.getAllByTestId("heat-xtick").map((t) => t.textContent)).toEqual(["W1", "W2", "W3"]);
    expect(screen.getAllByTestId("heat-ytick").map((t) => t.textContent)).toEqual(["P1", "P2"]);
    expect(screen.getByTestId("heat-x-title")).toHaveTextContent("Atelier");
    expect(screen.getByTestId("heat-y-title")).toHaveTextContent("Produit");
  });

  it("without titles from the engine, the axes are titled by the field names", () => {
    const { x_label, y_label, ...bare } = result.heatmap;
    renderMap(visual, { ...result, heatmap: bare });
    expect(screen.getByTestId("heat-x-title")).toHaveTextContent("atelier");
    expect(screen.getByTestId("heat-y-title")).toHaveTextContent("produit");
  });

  it("fills the cell on the colour scale, different for higher values", () => {
    renderMap();
    const hi = screen.getByTestId("heat-P1-W1").style.fill;
    const lo = screen.getByTestId("heat-P1-W2").style.fill;
    expect(hi).toContain("color-mix");
    expect(hi).not.toEqual(lo);
  });

  it("a status colour from thresholds wins over the gradient", () => {
    renderMap();
    expect(screen.getByTestId("heat-P2-W3").style.fill).toContain("--v2-bad");
  });

  it("shows the values in the cells, or not when show_values is false", () => {
    renderMap();
    expect(screen.getByTestId("heat-val-P1-W1")).toHaveTextContent("80");
    renderMap({ ...visual, show_values: false });
    expect(screen.getAllByTestId("heat-val-P1-W1")).toHaveLength(1);
  });

  it("has a colour bar with min, max and the measure title", () => {
    renderMap();
    const legend = screen.getByTestId("heat-legend");
    expect(legend).toHaveTextContent("8");
    expect(legend).toHaveTextContent("80");
    expect(legend).toHaveTextContent("Pièces rebutées");
    expect(legend.querySelector("rect").getAttribute("fill")).toMatch(/^url\(#/);
  });

  it("hovering a cell shows a tooltip with x, y and the value; leaving hides it", () => {
    renderMap();
    const cell = screen.getByTestId("heat-P1-W2");
    fireEvent.mouseEnter(cell);
    const tip = screen.getByRole("tooltip");
    expect(tip).toHaveTextContent("Produit");
    expect(tip).toHaveTextContent("P1");
    expect(tip).toHaveTextContent("Atelier");
    expect(tip).toHaveTextContent("W2");
    expect(tip).toHaveTextContent("8");
    fireEvent.mouseLeave(cell);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("a click on a cell applies the click filters of x and y", () => {
    const crossFilter = vi.fn();
    renderMap(
      { ...visual, click_filters: { atelier: "atelier", produit: "produit" } },
      result,
      { data: { components: {} }, loading: false, values: {}, crossFilter },
    );
    fireEvent.click(screen.getByTestId("heat-P1-W2"));
    expect(crossFilter).toHaveBeenCalledWith("atelier", "W2");
    expect(crossFilter).toHaveBeenCalledWith("produit", "P1");
  });

  it("no cells: empty state, no chart", () => {
    renderMap(visual, { ...result, rows: [], heatmap: { x_values: [], y_values: [] } });
    expect(screen.queryByRole("img")).toBeNull();
  });
});

describe("cellIntensity", () => {
  it("maps min..max to 0..1 and clamps", () => {
    const axes = { min: 0, max: 100 };
    expect(cellIntensity(0, axes)).toBe(0);
    expect(cellIntensity(50, axes)).toBe(0.5);
    expect(cellIntensity(150, axes)).toBe(1);
  });

  it("a flat domain gives full intensity", () => {
    expect(cellIntensity(5, { min: 5, max: 5 })).toBe(1);
  });

  it("diverging: distance to mid, signed", () => {
    const axes = { min: 0, max: 100, mid: 50 };
    expect(cellIntensity(100, axes, { scheme: "diverging" })).toBe(1);
    expect(cellIntensity(0, axes, { scheme: "diverging" })).toBe(-1);
    expect(cellIntensity(50, axes, { scheme: "diverging" })).toBe(0);
  });
});

describe("rampColor", () => {
  it("higher is bad: good at the low end, bad at the high end", () => {
    expect(rampColor(0, { higher_is: "bad" })).toContain("--v2-good");
    expect(rampColor(1, { higher_is: "bad" })).toContain("--v2-bad");
  });

  it("higher is good: the reverse", () => {
    expect(rampColor(0, { higher_is: "good" })).toContain("--v2-bad");
    expect(rampColor(1, { higher_is: "good" })).toContain("--v2-good");
  });
});

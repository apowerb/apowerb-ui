import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import HeatmapVisual, { cellIntensity } from "../visuals/HeatmapVisual";
import { Ctx } from "./testUtils";

const visual = { type: "heatmap", source: "prod", x: "atelier", y: "produit", series: [{ key: "rebuts" }] };
const result = {
  type: "heatmap",
  rows: [
    { x: "W1", y: "P1", value: 80, label: "80" },
    { x: "W2", y: "P1", value: 8, label: "8" },
    { x: "W3", y: "P2", value: 40, label: "40", color: "bad" },
  ],
  heatmap: { x_values: ["W1", "W2", "W3"], y_values: ["P1", "P2"], min: 8, max: 80 },
  meta: {},
};

function renderMap(v = visual, r = result, ctx = { data: { components: {} }, loading: false }) {
  return render(
    <Ctx value={ctx}>
      <HeatmapVisual visual={v} result={r} />
    </Ctx>,
  );
}

describe("HeatmapVisual", () => {
  it("draws one column per x value and one row per y value, in the given order", () => {
    renderMap();
    const grid = screen.getByRole("table");
    const headers = within(grid).getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(["", "W1", "W2", "W3"]);
    const rowHeads = within(grid).getAllByRole("rowheader").map((h) => h.textContent);
    expect(rowHeads).toEqual(["P1", "P2"]);
  });

  it("colours the cell background, stronger for higher values", () => {
    renderMap();
    const hi = screen.getByTestId("heat-P1-W1");
    const lo = screen.getByTestId("heat-P1-W2");
    expect(hi.style.background).toContain("color-mix");
    expect(lo.style.background).toContain("color-mix");
    expect(hi.style.background).not.toEqual(lo.style.background);
    expect(hi).toHaveTextContent("80");
  });

  it("an absent cell is empty, without background", () => {
    renderMap();
    const empty = screen.getByTestId("heat-P2-W1");
    expect(empty).toHaveTextContent("—");
    expect(empty.style.background).toBe("");
  });

  it("a status colour from thresholds wins over the gradient", () => {
    renderMap();
    expect(screen.getByTestId("heat-P2-W3").style.background).toContain("--v2-bad");
  });

  it("hides the values when show_values is false, keeps them in the title", () => {
    renderMap({ ...visual, show_values: false });
    const cell = screen.getByTestId("heat-P1-W1");
    expect(cell).not.toHaveTextContent("80");
    expect(cell.getAttribute("title")).toContain("80");
  });

  it("shows a legend with the domain bounds", () => {
    renderMap();
    const legend = screen.getByTestId("heat-legend");
    expect(legend).toHaveTextContent("8");
    expect(legend).toHaveTextContent("80");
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

  it("no cells: empty state", () => {
    renderMap(visual, { ...result, rows: [], heatmap: { x_values: [], y_values: [] } });
    expect(screen.queryByRole("table")).toBeNull();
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

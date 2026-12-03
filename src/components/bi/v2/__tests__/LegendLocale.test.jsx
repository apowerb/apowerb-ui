import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import BarVisual from "../visuals/BarVisual";
import Waterfall from "../visuals/Waterfall";
import { LEGEND_TEXT } from "../visuals/ChartLegend";
import { Ctx, FILTERS } from "./testUtils";

vi.mock("recharts", async (orig) => (await import("./testUtils")).sizedRecharts(orig));

// The legend speaks the dashboard's language (like its titles and series labels),
// not the app UI language: a French dashboard viewed in an English UI stays French.
const drawIn = (locale, el) =>
  render(
    <Ctx value={{ dashboard: { id: "d1", filters: FILTERS, locale }, data: { components: {} }, loading: false }}>{el}</Ctx>,
  );
const legendTexts = () => within(screen.getByTestId("chart-legend")).getAllByTestId("legend-item").map((i) => i.textContent);

const coloured = [
  { m: "a", taux: 0.01, _color_taux: "good" },
  { m: "b", taux: 0.05, _color_taux: "warn" },
  { m: "c", taux: 0.09, _color_taux: "bad" },
];
const bar = <BarVisual visual={{ type: "bar", x: "m", series: [{ key: "taux", label: "Taux" }] }} result={{ rows: coloured }} />;
const steps = [
  { label: "Début", value: 10, kind: "start" },
  { label: "Ventes", value: 5, kind: "increase" },
  { label: "Retours", value: -2, kind: "decrease" },
];

describe("legend language follows the dashboard", () => {
  it("French dashboard: statuses in French", () => {
    drawIn("fr", bar);
    expect(legendTexts()).toEqual(["Taux", "Dans l'objectif", "À surveiller", "Hors seuil"]);
  });

  it("English dashboard: statuses in English", () => {
    drawIn("en", bar);
    expect(legendTexts()).toEqual(["Taux", "On target", "To watch", "Off threshold"]);
  });

  it("waterfall kinds in the dashboard language", () => {
    drawIn("fr", <Waterfall result={{ rows: steps }} />);
    expect(legendTexts()).toEqual(["Total", "Hausse", "Baisse"]);
  });

  it("an unknown language falls back to English", () => {
    drawIn("de", bar);
    expect(legendTexts()).toContain("Off threshold");
  });

  it("every legend text exists in French and English", () => {
    expect(Object.keys(LEGEND_TEXT.fr).sort()).toEqual(Object.keys(LEGEND_TEXT.en).sort());
    for (const lang of ["fr", "en"]) for (const v of Object.values(LEGEND_TEXT[lang])) expect(v).toBeTruthy();
  });
});

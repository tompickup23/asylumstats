/**
 * The measure behind tests/kit-charts.spec.ts, run in the page. For each kit figure it finds
 * the drawings (the outer svg.ek-chart elements), keeps the ones the page shows, and in those
 * measures only rendered text: a <text> that draws a box. Text in a hidden drawing, in <defs>
 * or in a <pattern> draws no box and is not measured. Each figure is named by its caption and
 * each finding by the drawing it is in, so a report never borrows the id of a pattern.
 * tests/kit-charts-fixture.spec.ts proves it still catches a real overflow.
 */
export interface FigureReport {
  id: string;
  drawings: number;
  shown: number;
  shownDrawings: string[];
  small: string[];
  overflow: string[];
  table: boolean;
  csv: boolean;
}

export function measureKitFigures(min: number): FigureReport[] {
  const shown = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
  };
  const drawingName = (svg: Element) => {
    const cls = svg.getAttribute("class") ?? "";
    return /ek-chart-phone/.test(cls) ? "phone drawing" : /ek-chart-desk/.test(cls) ? "desk drawing" : "single drawing";
  };
  const figures = [...document.querySelectorAll("figure.ek-figure")];
  return figures.map((figure, i) => {
    const svgs = [...figure.querySelectorAll("svg.ek-chart")].filter((svg) => !svg.parentElement?.closest("svg"));
    const visible = svgs.filter(shown);
    const small: string[] = [];
    const overflow: string[] = [];
    for (const svg of visible) {
      const box = svg.getBoundingClientRect();
      const name = drawingName(svg);
      // The drawing's units print one for one with CSS pixels at scale 1.
      const scale = box.width / (svg as SVGSVGElement).viewBox.baseVal.width;
      for (const t of svg.querySelectorAll("text")) {
        if (!shown(t)) continue;
        const r = t.getBoundingClientRect();
        const px = parseFloat(getComputedStyle(t).fontSize) * scale;
        if (px < min - 0.01) small.push(`${name}: ${t.textContent} ${px.toFixed(1)}px`);
        if (r.left < box.left - 1 || r.right > box.right + 1)
          overflow.push(`${name}: ${t.textContent} (${Math.max(box.left - r.left, r.right - box.right).toFixed(1)} px past)`);
      }
    }
    // Named by the figure's caption, else its first figure key: never by an id inside a drawing.
    const caption = figure.querySelector("figcaption")?.textContent?.trim().replace(/\s+/g, " ").slice(0, 70);
    const key = figure.getAttribute("data-figure")?.split(" ")[0];
    return {
      id: figure.id || caption || key || `figure ${i + 1}`,
      drawings: svgs.length,
      shown: visible.length,
      shownDrawings: visible.map(drawingName),
      small,
      overflow,
      table: Boolean(figure.querySelector("table")),
      csv: Boolean(figure.querySelector("a.ek-csv[href]"))
    };
  });
}

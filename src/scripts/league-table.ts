/**
 * Sorting (by heading, or by the "Sort by" menu where a phone hides the headings), region filter, council search and "download this view as CSV" for every
 * LeagueTable on the page. The table is complete and in its default order without this;
 * the script only reorders and hides rows the server already drew. Nulls sort last in
 * both directions, because "Not published" is not a small number.
 */
type Direction = "ascending" | "descending";

function cellValue(row: HTMLTableRowElement, index: number): number | string | null {
  const cell = row.cells[index] as HTMLElement | undefined;
  if (!cell) return null;
  const raw = cell.dataset.value;
  if (raw === undefined) return (cell.textContent ?? "").trim().toLowerCase();
  return raw === "" ? null : Number(raw);
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function setUp(root: HTMLElement) {
  const table = root.querySelector("table");
  const body = table?.tBodies[0];
  if (!table || !body) return;
  const headers = [...table.tHead!.rows[0].cells] as HTMLTableCellElement[];
  const rows = [...body.rows];
  const search = root.querySelector<HTMLInputElement>("[data-lt-search]");
  const region = root.querySelector<HTMLSelectElement>("[data-lt-region]");
  const count = root.querySelector<HTMLElement>("[data-lt-count]");
  const download = root.querySelector<HTMLButtonElement>("[data-lt-csv]");
  const sortMenu = root.querySelector<HTMLSelectElement>("[data-lt-sort]");
  root.querySelector<HTMLElement>("[data-lt-controls]")?.removeAttribute("hidden");

  function sortBy(index: number, direction: Direction) {
    const factor = direction === "ascending" ? 1 : -1;
    const sorted = [...body!.rows].sort((a, b) => {
      const left = cellValue(a, index);
      const right = cellValue(b, index);
      if (left === null && right === null) return 0;
      if (left === null) return 1;
      if (right === null) return -1;
      if (typeof left === "number" && typeof right === "number") return (left - right) * factor;
      return String(left).localeCompare(String(right)) * factor;
    });
    body!.append(...sorted);
    headers.forEach((th, i) => {
      if (i === index) th.setAttribute("aria-sort", direction);
      else if (th.hasAttribute("aria-sort")) th.setAttribute("aria-sort", "none");
    });
    if (sortMenu) sortMenu.value = `${index}:${direction}`;
  }

  // The menu offers every heading both ways, worded for what each end means.
  const ends = (kind: string | undefined): [Direction, string][] =>
    kind === "text"
      ? [["ascending", "A to Z"], ["descending", "Z to A"]]
      : kind === "rank"
        ? [["ascending", "top first"], ["descending", "bottom first"]]
        : [["descending", "highest first"], ["ascending", "lowest first"]];
  if (sortMenu) {
    headers.forEach((th, index) => {
      for (const [direction, words] of ends(th.dataset.kind)) {
        sortMenu.add(new Option(`${th.dataset.label ?? ""}: ${words}`, `${index}:${direction}`));
      }
    });
    const opening = headers.findIndex((th) => th.getAttribute("aria-sort") === "ascending" || th.getAttribute("aria-sort") === "descending");
    if (opening >= 0) sortMenu.value = `${opening}:${headers[opening].getAttribute("aria-sort")}`;
    sortMenu.addEventListener("change", () => {
      const [index, direction] = sortMenu.value.split(":");
      sortBy(Number(index), direction as Direction);
    });
  }

  headers.forEach((th, index) => {
    th.querySelector("button")?.addEventListener("click", () => {
      const current = th.getAttribute("aria-sort");
      // Names and ranks read best from the top (A first, 1st first); amounts largest first.
      const firstDirection: Direction = th.dataset.kind === "text" || th.dataset.kind === "rank" ? "ascending" : "descending";
      const next: Direction =
        current === "descending" ? "ascending" : current === "ascending" ? "descending" : firstDirection;
      sortBy(index, next);
    });
  });

  // On a phone each row is a card, so the full list is very long. The script folds it to
  // the first 25 until the reader asks for all of them or starts filtering. Without the
  // script every row stays visible.
  const more = root.querySelector<HTMLButtonElement>("[data-lt-more]");
  let expanded = false;
  function fold() {
    const filtering = Boolean((search?.value ?? "").trim() || (region?.value ?? ""));
    const folded = !expanded && !filtering && rows.length > 25;
    root.classList.toggle("lt-folded", folded);
    if (more) more.hidden = !folded;
  }
  more?.addEventListener("click", () => {
    expanded = true;
    fold();
  });
  fold();

  // A place page links to its council's row (#council-<code>). If that row is past the
  // fold, open the list so the browser can land on it.
  function showTarget() {
    const id = decodeURIComponent(location.hash.slice(1));
    const target = id ? rows.find((row) => row.id === id) : undefined;
    if (!target) return;
    expanded = true;
    fold();
    target.scrollIntoView({ block: "center", behavior: "instant" });
  }
  window.addEventListener("hashchange", showTarget);
  showTarget();

  function filter() {
    const query = (search?.value ?? "").trim().toLowerCase();
    const wanted = region?.value ?? "";
    let shown = 0;
    for (const row of rows) {
      const visible = (!wanted || row.dataset.region === wanted) && (!query || (row.dataset.search ?? "").includes(query));
      row.hidden = !visible;
      if (visible) shown += 1;
    }
    fold();
    if (count) count.textContent = `Showing ${shown.toLocaleString("en-GB")} of ${rows.length.toLocaleString("en-GB")} councils`;
  }
  search?.addEventListener("input", filter);
  region?.addEventListener("change", filter);

  download?.addEventListener("click", () => {
    const labels = headers.map((th) => (th.dataset.label ?? th.textContent ?? "").trim());
    const lines = [["area_code", ...labels, "source"].map(csvCell).join(",")];
    const source = root.dataset.source ?? "";
    for (const row of body.rows) {
      if (row.hidden) continue;
      const cells = [...row.cells].map((cell) => {
        const raw = (cell as HTMLElement).dataset.value;
        return raw ?? (cell.textContent ?? "").trim();
      });
      lines.push([row.dataset.code ?? "", ...cells, source].map(csvCell).join(","));
    }
    const blob = new Blob([`${lines.join("\n")}\n`], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${root.dataset.csvName ?? "table"}-view.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  });
}

document.querySelectorAll<HTMLElement>("[data-league-table]").forEach(setUp);

/**
 * Small, deliberate transforms on a finding's rendered markdown.
 *
 * Findings are plain markdown, so their tables arrive as bare <table> elements with no
 * alignment and no way to scroll on a phone. Rather than ask every article to carry
 * alignment syntax, the template runs the rendered HTML through here:
 *
 *   - each table is wrapped in a labelled, keyboard-focusable scroll region, so a wide
 *     table scrolls inside itself and never pushes the page sideways at 390 px;
 *   - a column whose body cells are all figures gets class "num" on every cell, which the
 *     article styles right-align with tabular figures. The first column holds row labels
 *     and is never treated as numeric.
 *
 * `splitAtAnchor` lets the template place a component at a named anchor in the article
 * without editing the markdown.
 */

const TAGS = /<[^>]+>/g;
const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&nbsp;": " ", "&#x26;": "&", "&#x3C;": "<" };

const cellText = (html: string) =>
  html.replace(TAGS, "").replace(/&[#\w]+;/g, (e) => ENTITIES[e] ?? " ").trim();

/** Text that reads as a figure: £7,098M, 38%, +21.3%, £19.4M, 1,234, £7.1 billion, 2025-26. */
const NUMERIC = /^[~≈<>]?\s*[-+−]?\s*£?\s*\d[\d,.]*\s*(%|pp|[kmb]n?|[KMB]|million|billion|thousand)?(\s*(to|-)\s*£?\d[\d,.]*\s*(%|[kmb]n?|[KMB]|million|billion)?)?(\s*\([^)]*\))?$/;
/** Placeholders that do not decide a column either way. */
const EMPTY = /^(|-|n\/a|na|\.\.|:|x|\[x\]|\[c\]|\[z\])$/i;

export function isNumericCell(text: string): boolean {
  return NUMERIC.test(text.trim());
}

const ROW = /<tr>([\s\S]*?)<\/tr>/g;
const CELL = /<(th|td)([^>]*)>([\s\S]*?)<\/\1>/g;

function numericColumns(tableHtml: string): Set<number> {
  const body = tableHtml.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? "";
  const seen = new Map<number, { numeric: number; other: number }>();
  for (const [, row] of body.matchAll(ROW)) {
    let index = 0;
    for (const [, , , inner] of row.matchAll(CELL)) {
      const text = cellText(inner);
      const tally = seen.get(index) ?? { numeric: 0, other: 0 };
      if (!EMPTY.test(text)) {
        if (isNumericCell(text)) tally.numeric += 1;
        else tally.other += 1;
      }
      seen.set(index, tally);
      index += 1;
    }
  }
  const out = new Set<number>();
  for (const [index, tally] of seen) {
    if (index > 0 && tally.numeric > 0 && tally.other === 0) out.add(index);
  }
  return out;
}

function markColumns(tableHtml: string, columns: Set<number>): string {
  if (columns.size === 0) return tableHtml;
  return tableHtml.replace(ROW, (_row, inner: string) => {
    let index = 0;
    const cells = inner.replace(CELL, (_cell, tag: string, attrs: string, content: string) => {
      const mark = columns.has(index);
      index += 1;
      if (!mark) return `<${tag}${attrs}>${content}</${tag}>`;
      const withClass = /\bclass="/.test(attrs)
        ? attrs.replace(/\bclass="/, 'class="num ')
        : `${attrs} class="num"`;
      return `<${tag}${withClass}>${content}</${tag}>`;
    });
    return `<tr>${cells}</tr>`;
  });
}

/**
 * The article sits under the page's h1, so a body written from `###` would skip a level.
 * Lift each such heading to one below the heading above it, and leave class "as-h3" or
 * "as-h4" (the level as written) for the styles. Words and ids are untouched, and a body
 * that skips nothing comes back unchanged.
 */
export function liftSkippedHeadings(html: string): string {
  const open: Array<{ written: number; shown: number }> = [];
  return html.replace(/<h([2-6])\b([^>]*)>([\s\S]*?)<\/h\1>/g, (heading, level: string, attrs: string, content: string) => {
    const written = Number(level);
    while (open.length && open[open.length - 1]!.written >= written) open.pop();
    const shown = Math.min(written, (open[open.length - 1]?.shown ?? 1) + 1);
    open.push({ written, shown });
    if (shown === written) return heading;
    const marked = /\bclass="/.test(attrs)
      ? attrs.replace(/\bclass="/, `class="as-h${written} `)
      : `${attrs} class="as-h${written}"`;
    return `<h${shown}${marked}>${content}</h${shown}>`;
  });
}

/** Wrap each table in a scroll region and mark its numeric columns. */
export function enhanceArticleTables(html: string): string {
  let count = 0;
  return html.replace(/<table>([\s\S]*?)<\/table>/g, (table) => {
    count += 1;
    const marked = markColumns(table, numericColumns(table));
    return `<div class="article-table-scroll" role="region" tabindex="0" aria-label="Table ${count}, scrolls sideways on narrow screens">${marked}</div>`;
  });
}

/**
 * Split rendered HTML at an empty anchor such as `<span id="the-total"></span>`, so a
 * component lands under the heading that follows the anchor and that section's opening
 * paragraph. Markdown wraps a bare span in its own <p>, so the search starts at the
 * heading, not the anchor. If no heading follows, or the section opens with a table, the
 * split falls at the end of the anchor's own block. Returns null when the anchor is
 * absent, and the caller decides what that means.
 */
export function splitAtAnchor(html: string, id: string): [string, string] | null {
  const marker = html.search(new RegExp(`<[a-z]+ id="${id}"[^>]*>`));
  if (marker === -1) return null;
  const anchorBlockEnd = (() => {
    const close = html.indexOf("</p>", marker);
    const nextOpen = html.indexOf("<", html.indexOf(">", marker) + 1);
    // `<p><span id></span></p>`: step past the wrapping paragraph.
    return close !== -1 && html.slice(nextOpen, close).replace(/<\/?span[^>]*>/g, "").trim() === ""
      ? close + "</p>".length
      : html.indexOf(">", marker) + 1;
  })();
  const heading = html.slice(anchorBlockEnd).search(/^\s*<h[2-4][\s>]/);
  if (heading === -1) return [html.slice(0, anchorBlockEnd), html.slice(anchorBlockEnd)];
  const headingEnd = html.indexOf("</h", anchorBlockEnd);
  const afterHeading = html.indexOf(">", headingEnd) + 1;
  const opening = html.slice(afterHeading).match(/^\s*<p>[\s\S]*?<\/p>/);
  const at = opening ? afterHeading + opening[0].length : afterHeading;
  return [html.slice(0, at), html.slice(at)];
}

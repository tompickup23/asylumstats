#!/usr/bin/env node
/**
 * Social cards for the convictions by nationality section, drawn with the same Satori, resvg and
 * font chain as the site's Open Graph cards (src/lib/og/endpoint.ts, not imported or edited here).
 *
 *   node scripts/build/convictions-cards.mjs <output folder> [--include-waiting]
 *
 * Cards marked `wait` (01 and 06, which wait for the corrected nationality file) are described in
 * cards.md but their images are left as they are unless --include-waiting is given.
 *
 * Writes each card at 1080x1350 (portrait) and 1200x675 (landscape), and cards.md beside them:
 * headline, every figure with what it counts and its source table, and post text. Every number is
 * read from src/lib/convictions-figures.ts through headline(), which refuses a figure the analysis
 * did not reproduce twice, so a card cannot lead with a figure calculated once. Nationality verdicts
 * are words, not figures; where a card prints a nationality's range it prints the main-model range
 * on each population basis only where that range was reproduced twice.
 *
 * Copy rules as tests/convictions.test.ts: conviction occasions, never people; "recorded under a
 * foreign nationality"; no immigration status; nationalities alphabetical within a verdict, never
 * ranked; no publisher name on any card.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createJiti } from "jiti";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const out = process.argv[2];
if (!out) {
  console.error("Usage: node scripts/build/convictions-cards.mjs <output folder>");
  process.exit(1);
}
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });

const jiti = createJiti(import.meta.url);
const F = await jiti.import("../../src/lib/convictions-figures.ts");
const D = await jiti.import("../../src/lib/convictions-data.ts");
const S = await jiti.import("../../src/lib/convictions-section.ts");
const { headline, show, range, withRange, fmt, fig, ICO, nationalityRecords, ratioRange, BOTH_BASES } = F;
const mart = D.convictionsMart();

/* ---------------------------------------------------------------------------------------------- */
/* Figures: every one through headline()                                                           */
/* ---------------------------------------------------------------------------------------------- */

const used = new Map(); // key -> what it counts, for cards.md
const h = (key) => {
  const f = headline(key);
  used.set(key, f);
  return show(key);
};
const hr = (key) => {
  const f = headline(key);
  used.set(key, f);
  return withRange(key);
};
const hrange = (key) => {
  const f = headline(key);
  used.set(key, f);
  return range(key);
};
const hv = (key) => {
  const f = headline(key);
  used.set(key, f);
  return f;
};

/* ---------------------------------------------------------------------------------------------- */
/* Drawing                                                                                         */
/* ---------------------------------------------------------------------------------------------- */

const fonts = (() => {
  const load = (f) => readFileSync(join(process.cwd(), "src", "assets", "fonts", f));
  return [
    { name: "Source Sans 3", data: load("SourceSans3-Regular.woff"), weight: 400, style: "normal" },
    { name: "Source Sans 3", data: load("SourceSans3-SemiBold.woff"), weight: 600, style: "normal" },
    { name: "Source Serif 4", data: load("SourceSerif4-SemiBold.woff"), weight: 600, style: "normal" }
  ];
})();

// The estate ground, as the site's Open Graph cards use it.
const C = {
  ground: "#0f1317",
  panel: "#171d22",
  rule: "#2a333b",
  accent: "#82abcb",
  accentDeep: "#5b86a6",
  text: "#f4f6f7",
  muted: "#98a3ac",
  above: "#e8b661",
  below: "#82abcb",
  neutral: "#6b7680",
  uk: "#7fc9a8"
};

const SIZES = {
  portrait: { w: 1080, h: 1350, inner: 952, pad: 64, kicker: 20, title: 52, body: 27, small: 21, foot: 16, big: 130 },
  landscape: { w: 1200, h: 675, inner: 1120, pad: 40, kicker: 15, title: 34, body: 19, small: 15, foot: 13, big: 84 }
};

/** A Satori element. Children that are arrays are flattened; false and null are dropped. */
function el(type, style, ...children) {
  const kids = children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false);
  const s = { display: "flex", ...style };
  return { type, props: { style: s, children: kids.length === 0 ? undefined : kids.length === 1 ? kids[0] : kids } };
}
const col = (style, ...c) => el("div", { flexDirection: "column", ...style }, ...c);
const row = (style, ...c) => el("div", { flexDirection: "row", ...style }, ...c);
const text = (style, t) => el("div", style, String(t));
/** Running text, bounded so it wraps inside the card. */
const para = (z, style, t) => el("div", { width: `${z.inner}px`, lineHeight: 1.3, ...style }, String(t));

const SITE = "asylumstats.co.uk";
const PNC_LINE = (table) => `Source: Ministry of Justice, PNC conviction data by Nationality Adhoc 2020-2025, ${table}, 18 December 2026.`;
const ANALYSIS_LINE = (table) =>
  `Source: Ministry of Justice, PNC conviction data by Nationality Adhoc 2020-2025, ${table}, 18 December 2026; Criminal Justice Statistics Quarterly, December 2025; ONS population estimates and Census 2021. Analysis: ${SITE}.`;

function frame(size, { kicker, title, body, source, extraNote }) {
  const z = SIZES[size];
  return col(
    { boxSizing: "border-box", width: `${z.w}px`, height: `${z.h}px`, background: C.ground, color: C.text, fontFamily: "Source Sans 3", padding: `${z.pad}px`, justifyContent: "space-between" },
    col(
      { gap: `${Math.round(z.pad / 4)}px`, flexShrink: 0 },
      row(
        { alignItems: "center", gap: "12px" },
        row({ alignItems: "flex-end", gap: "4px", height: `${z.kicker * 1.4}px` },
          el("div", { width: `${z.kicker * 0.45}px`, height: `${z.kicker * 1.4}px`, background: C.accent, borderRadius: "2px" }),
          el("div", { width: `${z.kicker * 0.45}px`, height: `${z.kicker * 0.9}px`, background: C.accentDeep, borderRadius: "2px" })
        ),
        text({ fontSize: `${z.kicker}px`, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: C.accent }, kicker)
      ),
      para(z, { fontFamily: "Source Serif 4", fontWeight: 600, fontSize: `${z.title}px`, lineHeight: 1.12, color: C.text }, title)
    ),
    col({ flexGrow: 1, flexShrink: 1, minHeight: 0, justifyContent: "center", paddingTop: `${Math.round(z.pad / 3)}px`, paddingBottom: `${Math.round(z.pad / 3)}px` }, body(z, size)),
    col(
      { flexShrink: 0, width: `${z.inner}px`, gap: "6px", borderTop: `1px solid ${C.rule}`, paddingTop: `${Math.round(z.pad / 3)}px` },
      para(z, { fontSize: `${z.foot + 1}px`, fontWeight: 600, color: C.text }, `Conviction occasions, not people.${extraNote ? ` ${extraNote}` : ""}`),
      para(z, { fontSize: `${z.foot}px`, color: C.muted }, source),
      text({ fontSize: `${z.foot + 1}px`, fontWeight: 600, color: C.accent }, SITE)
    )
  );
}

async function render(name, size, tree) {
  const z = SIZES[size];
  const svg = await satori(tree, { width: z.w, height: z.h, fonts });
  const png = new Resvg(svg, { fitTo: { mode: "width", value: z.w } }).render().asPng();
  const file = join(OUT, `${name}-${z.w}x${z.h}.png`);
  writeFileSync(file, png);
  return file;
}

/* ---------------------------------------------------------------------------------------------- */
/* Shared pieces                                                                                   */
/* ---------------------------------------------------------------------------------------------- */

const VERDICT_COLOUR = { above: C.above, below: C.below, "not distinguishable": C.neutral, "depends on the population measure": C.above };
const VERDICT_WORD = { above: "Above", below: "Below", "not distinguishable": "Not distinguishable", "depends on the population measure": "Depends on the measure" };

function swatch(verdict, px) {
  const filled = verdict === "above" || verdict === "below";
  return el("div", {
    width: `${px}px`,
    height: `${px}px`,
    borderRadius: "3px",
    boxSizing: "border-box",
    background: filled ? VERDICT_COLOUR[verdict] : "transparent",
    border: filled ? "none" : `2px solid ${VERDICT_COLOUR[verdict]}`
  });
}

function legend(z) {
  return row(
    { gap: "18px", flexWrap: "wrap", fontSize: `${z.small}px`, color: C.muted },
    ["above", "below", "not distinguishable", "depends on the population measure"].map((v) =>
      row({ alignItems: "center", gap: "6px" }, swatch(v, z.small), text({}, VERDICT_WORD[v]))
    )
  );
}

/** A bar from zero to the recorded value, with a thin line from low to high. Scale 0 to max. */
function rangeBar(z, { label, value, low, high, max, colour, valueText, rangeText, width }) {
  const px = (v) => `${Math.round((v / max) * width)}px`;
  return col(
    { gap: "6px" },
    row({ justifyContent: "space-between", fontSize: `${z.body}px` }, text({ color: C.text, fontWeight: 600 }, label), text({ color: C.text, fontWeight: 600 }, valueText)),
    el(
      "div",
      { position: "relative", width: `${width}px`, height: `${Math.round(z.body * 1.1)}px`, background: C.panel, borderRadius: "3px" },
      el("div", { position: "absolute", left: "0px", top: "0px", height: "100%", width: px(value), background: colour, borderRadius: "3px" }),
      el("div", { position: "absolute", left: px(low), top: "45%", height: "10%", width: `${Math.max(2, Math.round(((high - low) / max) * width))}px`, background: C.text }),
      el("div", { position: "absolute", left: px(low), top: "15%", height: "70%", width: "2px", background: C.text }),
      el("div", { position: "absolute", left: px(high), top: "15%", height: "70%", width: "2px", background: C.text })
    ),
    rangeText ? text({ fontSize: `${z.small}px`, color: C.muted }, rangeText) : null
  );
}

/** Two bars from zero side by side for each year. */
function pairedBars(z, { rows, max, height, colourA, colourB, labelA, labelB, fmtA, fmtB }) {
  const barW = Math.round(z.body * 1.5);
  return col(
    { gap: "10px" },
    row({ gap: "20px", fontSize: `${z.small}px`, color: C.muted },
      row({ alignItems: "center", gap: "6px" }, el("div", { width: `${z.small}px`, height: `${z.small}px`, background: colourA }), text({}, labelA)),
      row({ alignItems: "center", gap: "6px" }, el("div", { width: `${z.small}px`, height: `${z.small}px`, background: colourB }), text({}, labelB))
    ),
    row(
      { width: `${z.inner}px`, alignItems: "flex-end", justifyContent: "space-around", height: `${height + z.small * 3.6}px`, borderBottom: `1px solid ${C.rule}` },
      rows.map((r) =>
        col(
          { alignItems: "center", gap: "4px" },
          row(
            { alignItems: "flex-end", gap: "4px" },
            col({ alignItems: "center", gap: "2px" }, text({ fontSize: `${z.small - 2}px`, color: C.text }, fmtA(r)), el("div", { width: `${barW}px`, height: `${Math.max(2, Math.round((r.a / max) * height))}px`, background: colourA })),
            col({ alignItems: "center", gap: "2px" }, text({ fontSize: `${z.small - 2}px`, color: C.text }, fmtB(r)), el("div", { width: `${barW}px`, height: `${Math.max(2, Math.round((r.b / max) * height))}px`, background: colourB }))
          )
        )
      )
    ),
    row({ width: `${z.inner}px`, justifyContent: "space-around" }, rows.map((r) => text({ width: `${barW * 2 + 4}px`, justifyContent: "center", fontSize: `${z.small}px`, color: C.muted }, r.label)))
  );
}

/** A ratio scale with a line at 1 and two intervals per row: main model (solid) and every sensitivity (faint). */
function ratioRows(z, { rows, max, width, nameWidth }) {
  const px = (v) => Math.round((Math.min(v, max) / max) * width);
  return col(
    { gap: `${Math.round(z.small * 0.55)}px` },
    rows.map((r) =>
      row(
        { alignItems: "center", gap: "12px" },
        text({ width: `${nameWidth}px`, fontSize: `${z.small}px`, color: C.text }, r.name),
        el(
          "div",
          { position: "relative", width: `${width}px`, height: `${Math.round(z.small * 1.3)}px` },
          el("div", { position: "absolute", left: `${px(1)}px`, top: "0px", height: "100%", width: "2px", background: C.muted }),
          el("div", { position: "absolute", left: `${px(r.all[0])}px`, top: "35%", height: "30%", width: `${Math.max(3, px(r.all[1]) - px(r.all[0]))}px`, background: C.rule }),
          el("div", { position: "absolute", left: `${px(r.main[0])}px`, top: "20%", height: "60%", width: `${Math.max(3, px(r.main[1]) - px(r.main[0]))}px`, background: r.colour, borderRadius: "2px" })
        ),
        text({ width: `${Math.round(z.small * 6.5)}px`, fontSize: `${z.small - 1}px`, color: C.muted }, r.text)
      )
    ),
    row({ gap: "12px" }, el("div", { width: `${nameWidth}px` }),
      el("div", { position: "relative", width: `${width}px`, height: `${z.small + 4}px` },
        [0, 1, 2, 3].filter((t) => t <= max).map((t) => text({ position: "absolute", left: `${px(t) - 4}px`, top: "0px", fontSize: `${z.small - 2}px`, color: C.muted }, t))
      )
    )
  );
}

/* ---------------------------------------------------------------------------------------------- */
/* The cards                                                                                       */
/* ---------------------------------------------------------------------------------------------- */

const cards = [];

// 1. Nationality by offence group: verdicts.
{
  const OFF = [
    ["sexual", "Sexual"], ["robbery", "Robbery"], ["theft", "Theft"], ["cda", "Damage"], ["drugs", "Drugs"], ["weapons", "Weapons"], ["violence_2020_2022", "Violence*"], ["six", "Six groups"]
  ];
  const byNat = new Map();
  for (const n of nationalityRecords()) {
    if (!OFF.some(([k]) => k === n.offenceKey)) continue;
    if (!byNat.has(n.nationality)) byNat.set(n.nationality, new Map());
    byNat.get(n.nationality).set(n.offenceKey, n.verdict);
  }
  const nats = [...byNat.entries()].filter(([, m]) => m.size >= 3).sort((a, b) => a[0].localeCompare(b[0], "en-GB"));
  const counts = { above: 0, below: 0, "not distinguishable": 0, "depends on the population measure": 0 };
  for (const [, m] of nats) for (const v of m.values()) counts[v]++;
  const grid = (z, size) => {
    const perCol = size === "portrait" ? Math.ceil(nats.length / 2) : Math.ceil(nats.length / 3);
    const groups = [];
    for (let i = 0; i < nats.length; i += perCol) groups.push(nats.slice(i, i + perCol));
    const cell = size === "portrait" ? 20 : 14;
    const gap = size === "portrait" ? 6 : 4;
    const nameW = size === "portrait" ? 200 : 150;
    const rowH = size === "portrait" ? 28 : 15;
    const fs = size === "portrait" ? 18 : 12;
    const headH = size === "portrait" ? 100 : 62;
    const header = row({ gap: `${gap}px`, height: `${headH}px`, alignItems: "flex-end", paddingBottom: "4px" }, el("div", { width: `${nameW}px` }),
      OFF.map(([, label]) => el("div", { position: "relative", width: `${cell}px`, height: `${headH}px` },
        text({ position: "absolute", left: `${Math.round(cell * 1.5 - fs * 0.6)}px`, bottom: "0px", width: `${headH}px`, height: `${Math.round(fs * 1.2)}px`, fontSize: `${fs - 1}px`, color: C.muted, transformOrigin: "0% 100%", transform: `translateY(-${Math.round(fs * 1.2)}px) rotate(-90deg) translateX(-${0}px)`, whiteSpace: "nowrap" }, label)))
    );
    return col(
      { gap: `${size === "portrait" ? 14 : 8}px` },
      row({ gap: `${size === "portrait" ? 40 : 22}px` },
        groups.map((g) =>
          col({ gap: "0px" }, header,
            g.map(([name, m]) =>
              row({ gap: `${gap}px`, height: `${rowH}px`, alignItems: "center" },
                text({ width: `${nameW}px`, fontSize: `${fs}px`, color: C.text }, name),
                OFF.map(([k]) => (m.has(k) ? swatch(m.get(k), cell) : el("div", { width: `${cell}px`, height: `${cell}px`, alignItems: "center", justifyContent: "center" }, el("div", { width: "4px", height: "4px", borderRadius: "2px", background: C.rule }))))
              )
            )
          )
        )
      ),
      legend(z),
      para(z, { fontSize: `${z.small - 2}px`, color: C.muted, lineHeight: 1.3  },
        `Set against an age and sex benchmark, 2020 to 2025, on the ${BOTH_BASES}. Above or below only if every measure agrees. Alphabetical; a dot means fewer than 50 occasions. *Violence 2020 to 2022 only.`)
    );
  };
  cards.push({
    name: "01-nationality-by-offence-group",
    kicker: "Convictions by nationality",
    title: "Against what age and sex predict, most results are not above",
    body: grid,
    source: ANALYSIS_LINE("Tables 1A to 6A"),
    figures: [
      `Grid of ${nats.length} recorded nationalities with results for at least three of the eight offence measures shown, and their verdicts: above ${counts.above}, below ${counts.below}, not distinguishable ${counts["not distinguishable"]}, depends on the measure ${counts["depends on the population measure"]} (cells counted from the mart).`,
      "Verdicts are words, not figures. Each rests on the analysis's fixed rule applied to a range across every sensitivity, a range calculated once (single_run); the card prints no ratio."
    ],
    post: "Convictions by recorded nationality, 2020 to 2025, set against what age and sex predict. Most results are below or not distinguishable; nationalities alphabetical, ranges on two population bases. Conviction occasions, not people.",
    caveat: "WAIT: not regenerated in batch one. The verdicts count a passport basis the analysis calls unusable and rest on ranges calculated once; this card is rebuilt from the corrected nationality file (v2), with solid colour only for results reproduced twice.",
    wait: true
  });
}

// 2. Three shares in 2025, with the benchmark beside them so the shares never travel alone.
{
  const keys = ["all7", "sexual", "20A.2"];
  const names = { all7: "Seven published offence groups (Table 6A)", sexual: "Sexual offences", "20A.2": "Sexual assault on a female (code 20A.2)" };
  const body = (z, size) => {
    const width = size === "portrait" ? 950 : 1110;
    return col({ gap: `${size === "portrait" ? 32 : 12}px` },
      keys.map((k) => {
        const f = hv(`share.${k}.2025`);
        h(`count.${k}.2025.foreign`); h(`count.${k}.2025.known`);
        return rangeBar(z, {
          label: names[k], value: f.value, low: f.low, high: f.high, max: 40, colour: C.accentDeep, width,
          valueText: show(`share.${k}.2025`),
          rangeText: `${show(`count.${k}.2025.foreign`)} of ${show(`count.${k}.2025.known`)} occasions with a recorded nationality. Range ${range(`share.${k}.2025`)}.`
        });
      }),
      para(z, { fontSize: `${z.body - 2}px`, color: C.text, lineHeight: 1.35, borderLeft: `4px solid ${C.accent}`, paddingLeft: "14px", width: `${z.inner - 18}px` },
        `A share ignores age and sex. Against an age and sex benchmark, 2020 to 2025: six groups without violence ${hrange("bench.six.2020-2025")} on the main model, ${hrange("benchAll.six.2020-2025")} across every sensitivity; sexual offences as a group ${hrange("bench.sexual.2020-2025")}, not distinguishable from 1.`),
      para(z, { fontSize: `${z.small - 1}px`, color: C.muted, lineHeight: 1.3 }, "Bars from zero; scale to 40%. The line runs from counting every Unknown nationality as United Kingdom to counting every one as foreign.")
    );
  };
  cards.push({
    name: "02-three-shares-2025",
    kicker: "Convictions by nationality, 2025",
    title: "Share of conviction occasions recorded under a foreign nationality",
    body,
    source: ANALYSIS_LINE("Tables 6A and 6C, and Tables 1A to 6A"),
    figures: [...keys.flatMap((k) => [`share.${k}.2025`, `count.${k}.2025.foreign`, `count.${k}.2025.known`]), "bench.six.2020-2025", "benchAll.six.2020-2025", "bench.sexual.2020-2025"],
    post: `2025, seven published offence groups: ${show("share.all7.2025")} of conviction occasions with a recorded nationality were recorded under a foreign one. Against age and sex, six groups without violence sit at ${range("bench.six.2020-2025")} on the main model. Occasions, not people.`
  });
}

// 3. Sexual assault on a female.
{
  const lowestMain = () => fmt(hv("bench.20A.2.2020-2025").low, "ratio", 2);
  const ROWS3 = [
    ["20A.2", "Sexual assault on a female (20A.2)"],
    ["19C", "Rape of a female 16 or over (19C)"],
    ["sexual", "Sexual offences, all"],
    ["six", "Six groups, without violence"]
  ];
  const colour3 = (k) => (hv(`benchAll.${k}.2020-2025`).low > 1 ? C.above : hv(`benchAll.${k}.2020-2025`).high < 1 ? C.below : C.neutral);
  const body = (z, size) =>
    col({ gap: `${size === "portrait" ? 26 : 10}px` },
      row({ alignItems: "flex-end", gap: "24px" },
        text({ fontFamily: "Source Serif 4", fontWeight: 600, fontSize: `${size === "portrait" ? z.big : Math.round(z.big * 0.8)}px`, color: C.above, lineHeight: 1 }, h("share.20A.2.2025")),
        col({ gap: "4px", paddingBottom: "8px", width: `${z.inner - (size === "portrait" ? 330 : 240)}px` },
          para(z, { fontSize: `${z.body}px`, color: C.text, width: "100%" }, `${h("count.20A.2.2025.foreign")} of the ${h("count.20A.2.2025.known")} conviction occasions with a recorded nationality (${h("count.20A.2.2025.total")} in all)`),
          text({ fontSize: `${z.small}px`, color: C.muted }, `Range ${hrange("share.20A.2.2025")}, depending on Unknown nationality`)
        )
      ),
      para(z, { fontSize: `${z.body}px`, color: C.text, lineHeight: 1.35 },
        `Against an age and sex benchmark, 2020 to 2025, on the ${BOTH_BASES}: ${hrange("bench.20A.2.2020-2025")} on the main model, ${hrange("benchAll.20A.2.2020-2025")} across every sensitivity. Above for usual residents; not tested against people not usually resident.`),
      para(z, { fontSize: `${z.body}px`, color: C.text, lineHeight: 1.35 },
        `People not usually resident can be convicted but are in no population count. The lowest main-model ratio, ${lowestMain()}, would reach 1 if about ${h("breakeven.lowestMain")} of these occasions involved them. No source measures that share.`),
      size === "portrait"
        ? ratioRows(z, {
            rows: ROWS3.map(([k, name]) => ({
              name, colour: colour3(k),
              main: [hv(`bench.${k}.2020-2025`).low, hv(`bench.${k}.2020-2025`).high],
              all: [hv(`benchAll.${k}.2020-2025`).low, hv(`benchAll.${k}.2020-2025`).high],
              text: range(`bench.${k}.2020-2025`)
            })),
            max: 3, width: 440, nameWidth: 330
          })
        : null,
      para(z, { fontSize: `${z.small}px`, color: C.muted, lineHeight: 1.3 },
        size === "portrait"
          ? "One offence code. Solid: main model, range printed. Faint: every sensitivity. Line at 1: what age and sex predict."
          : `One offence code. Sexual offences as a group: ${hrange("benchAll.sexual.2020-2025")} across every sensitivity, not distinguishable from 1.`)
    );
  cards.push({
    name: "03-one-offence-code",
    kicker: "Sexual assault on a female, code 20A.2",
    title: `${show("share.20A.2.2025")} of 2025 conviction occasions for sexual assault on a female with a recorded nationality were recorded under a foreign nationality`,
    body,
    source: ANALYSIS_LINE("Table 6C and Tables 1C to 6C"),
    figures: ["share.20A.2.2025", "count.20A.2.2025.foreign", "count.20A.2.2025.known", "count.20A.2.2025.total", "bench.20A.2.2020-2025", "benchAll.20A.2.2020-2025", "breakeven.lowestMain", ...ROWS3.slice(1).flatMap(([k]) => [`bench.${k}.2020-2025`, `benchAll.${k}.2020-2025`])],
    post: `Sexual assault on a female, 2025: ${show("share.20A.2.2025")} of conviction occasions with a recorded nationality were recorded under a foreign one. Above the age and sex benchmark on every basis tested for usual residents; not tested against people not usually resident.`
  });
}

// 4. Six groups without violence against the benchmark: below on the main model, straddling 1 across every sensitivity.
{
  const six = F.benchmarkReading("six");
  if (six.main !== "below 1" || six.all !== "straddles 1") throw new Error("Card 04's verdict on the six groups has changed; rewrite it");
  const body = (z, size) =>
    col({ gap: `${size === "portrait" ? 30 : 12}px` },
      col({ gap: "6px" },
        text({ fontSize: `${z.small}px`, color: C.muted }, "Main model"),
        row({ alignItems: "flex-end", gap: "20px" },
          text({ fontFamily: "Source Serif 4", fontWeight: 600, fontSize: `${Math.round(z.big * 0.7)}px`, color: C.text, lineHeight: 1 }, hrange("bench.six.2020-2025")),
          text({ fontSize: `${z.body}px`, color: C.text, paddingBottom: "6px" }, "below 1")
        )
      ),
      col({ gap: "6px" },
        text({ fontSize: `${z.small}px`, color: C.muted }, "Every sensitivity tested"),
        row({ alignItems: "flex-end", gap: "20px" },
          text({ fontFamily: "Source Serif 4", fontWeight: 600, fontSize: `${Math.round(z.big * 0.7)}px`, color: C.text, lineHeight: 1 }, hrange("benchAll.six.2020-2025")),
          text({ fontSize: `${z.body}px`, color: C.text, paddingBottom: "6px" }, "crosses 1")
        )
      ),
      para(z, { fontSize: `${z.body}px`, color: C.text, lineHeight: 1.35 },
        `Six offence groups without violence, 2020 to 2025, on the ${BOTH_BASES}. Below what age and sex predict on the main model; across every sensitivity, including Census 2021 populations held fixed, the range crosses 1, so not distinguishable.`),
      para(z, { fontSize: `${z.body}px`, color: C.text, lineHeight: 1.35 },
        `Violence is left out: its police computer count breaks in 2023. Theft is below on every construction: ${hrange("benchAll.theft.2020-2025")}.`),
      para(z, { fontSize: `${z.small}px`, color: C.muted, lineHeight: 1.3 },
        "1 would mean the share recorded under a foreign nationality matches what the non-UK population's age and sex predict. A ratio to a benchmark, not a rate of offending.")
    );
  cards.push({
    name: "04-six-groups-against-benchmark",
    kicker: "Convictions by nationality, 2020 to 2025",
    title: "Six offence groups: below what age and sex predict on the main model, not on every measure",
    body,
    source: ANALYSIS_LINE("Tables 1A to 6A"),
    figures: ["bench.six.2020-2025", "benchAll.six.2020-2025", "benchAll.theft.2020-2025"],
    post: `Six offence groups without violence, 2020 to 2025: conviction occasions recorded under a foreign nationality ran at ${range("bench.six.2020-2025")} times what age and sex predict on the main model, and ${range("benchAll.six.2020-2025")} across every sensitivity, which crosses 1.`
  });
}

// 5. Sexual offences: raw rise beside per head, foreign beside United Kingdom.
{
  const pair = (side, label, colour) => ({ side, label, colour });
  const sides = [pair("foreign", "Recorded under a foreign nationality", C.above), pair("uk", "Recorded as United Kingdom", C.uk)];
  const body = (z, size) =>
    col({ gap: `${size === "portrait" ? 34 : 14}px` },
      sides.map(({ side, label, colour }) =>
        col({ gap: "8px", borderLeft: `6px solid ${colour}`, paddingLeft: "18px" },
          text({ fontSize: `${z.body}px`, fontWeight: 600, color: C.text }, label),
          row({ gap: `${size === "portrait" ? 60 : 50}px` },
            col({ gap: "2px" }, text({ fontSize: `${z.small}px`, color: C.muted }, "Raw count"), text({ fontFamily: "Source Serif 4", fontWeight: 600, fontSize: `${Math.round(z.big * 0.6)}px`, color: C.text }, h(`trend.sexual.${side}.raw`)),
              text({ fontSize: `${z.small}px`, color: C.muted }, `${h(`trend.sexual.${side}.before`)} to ${h(`trend.sexual.${side}.after`)}`)),
            col({ gap: "2px" }, text({ fontSize: `${z.small}px`, color: C.muted }, "Per head of the matching population"), text({ fontFamily: "Source Serif 4", fontWeight: 600, fontSize: `${Math.round(z.big * 0.6)}px`, color: colour }, hrange(`trend.sexual.${side}.perHead`)),
              text({ fontSize: `${z.small}px`, color: C.muted }, "both population bases, low to high"))
          )
        )
      ),
      para(z, { fontSize: `${z.small}px`, color: C.muted, lineHeight: 1.3  },
        "2023 to 2025 pooled against 2020 to 2022 pooled. The non-UK population grew faster than the rest, so the raw rise overstates the change per head. The two per head ranges overlap.")
    );
  cards.push({
    name: "05-sexual-offences-raw-and-per-head",
    kicker: "Sexual offences, 2023 to 2025 against 2020 to 2022",
    title: "A raw rise is not a rise per head",
    body,
    source: ANALYSIS_LINE("Tables 1A to 6A"),
    figures: ["foreign", "uk"].flatMap((s) => [`trend.sexual.${s}.raw`, `trend.sexual.${s}.before`, `trend.sexual.${s}.after`, `trend.sexual.${s}.perHead`]),
    post: `Sexual offence conviction occasions recorded under a foreign nationality rose ${show("trend.sexual.foreign.raw").replace("+", "")} raw, 2023 to 2025 against 2020 to 2022; per head, ${range("trend.sexual.foreign.perHead")}. United Kingdom: ${range("trend.sexual.uk.perHead")} per head. The ranges overlap.`
  });
}

// 6. Sexual offences by nationality, grouped by verdict.
{
  const recs = nationalityRecords("sexual");
  const basisText = (n) => {
    const parts = [];
    for (const [b, label] of [["birth", "birth"], ["passport", "passport"]]) {
      const e = n[b];
      if (!e) continue;
      if (e.envelope.checked !== "reproduced_twice") return null;
      parts.push(`${label} ${ratioRange(e.envelope.min, e.envelope.max)}${e.usedInVerdict ? "" : " (unreliable)"}`);
    }
    return parts.join("; ");
  };
  const order = ["above", "below", "depends on the population measure", "not distinguishable"];
  const body = (z, size) => {
    const fs = size === "portrait" ? z.small : z.small - 2;
    const groups = order.map((v) => ({ v, items: recs.filter((n) => n.verdict === v) }));
    const block = (g) =>
      col({ gap: "4px" },
        row({ alignItems: "center", gap: "8px" }, swatch(g.v, fs), text({ fontSize: `${fs + 2}px`, fontWeight: 600, color: C.text }, `${VERDICT_WORD[g.v]} (${g.items.length})`)),
        g.v === "not distinguishable"
          ? para(z, { fontSize: `${fs}px`, color: C.text, lineHeight: 1.35  }, g.items.map((n) => n.nationality).join(", "))
          : g.items.map((n) => {
              const t = basisText(n);
              return row({ gap: "10px", fontSize: `${fs}px` }, text({ width: `${size === "portrait" ? 160 : 120}px`, color: C.text }, n.nationality), text({ color: C.muted }, t ?? "range calculated once: on the site"));
            })
      );
    if (size === "portrait") return col({ gap: "20px" }, groups.map(block), para(z, { fontSize: `${z.small - 2}px`, color: C.muted, lineHeight: 1.3  }, "Main model range on each population basis, where reproduced twice. Birth: born in the country. Passport: holding its passport; unreliable where most people born there hold another."));
    return row({ gap: "40px" }, col({ gap: "12px", width: "560px" }, block(groups[0]), block(groups[1])), col({ gap: "12px", width: "520px" }, block(groups[2]), block(groups[3])));
  };
  const counts = Object.fromEntries(order.map((v) => [v, recs.filter((n) => n.verdict === v).length]));
  cards.push({
    name: "06-sexual-offences-by-nationality",
    kicker: "Sexual offences, 2020 to 2025",
    title: "Sexual offences by recorded nationality, against age and sex",
    body,
    source: ANALYSIS_LINE("Tables 1A to 6A"),
    figures: [
      `Verdicts for the ${recs.length} recorded nationalities with at least 50 sexual offence conviction occasions, 2020 to 2025: above ${counts.above}, below ${counts.below}, depends on the measure ${counts["depends on the population measure"]}, not distinguishable ${counts["not distinguishable"]}. Alphabetical within each verdict.`,
      "Ranges printed are the main-model envelope on each basis, printed only where reproduced twice; others say the range is on the site."
    ],
    post: "Sexual offence convictions by recorded nationality, 2020 to 2025, against what age and sex predict: most nationalities not distinguishable from the benchmark; a few above, a few below. Ranges on two population bases. Occasions, not people.",
    caveat: "WAIT: not regenerated in batch one. To be rebuilt from the corrected nationality file (v2): a range for every nationality named, the non-resident caveat for above, the population basis named, solid colour only for results reproduced twice.",
    wait: true
  });
}

// 7. Offence groups: above, not distinguishable, below.
{
  const ROWS = [
    ["20A.2", "Sexual assault on a female (20A.2)"],
    ["19C", "Rape of a female 16 or over (19C)"],
    ["sexual", "Sexual offences"],
    ["drugs", "Drug offences"],
    ["weapons", "Possession of weapons"],
    ["robbery", "Robbery"],
    ["cda", "Criminal damage and arson"],
    ["six", "Six groups, without violence"],
    ["theft", "Theft"]
  ];
  /** Coloured above or below only where every sensitivity agrees; a range that crosses 1 is grey. */
  const colourOf = (k) => {
    const lo = hv(`benchAll.${k}.2020-2025`).low, hi = hv(`benchAll.${k}.2020-2025`).high;
    hv(`bench.${k}.2020-2025`);
    if (lo > 1) return C.above;
    if (hi < 1) return C.below;
    return C.neutral;
  };
  const body = (z, size) =>
    col({ gap: "14px" },
      para(z, { fontSize: `${z.body - 2}px`, color: C.text, lineHeight: 1.3 },
        "Sexual assault on a female (20A.2): above for usual residents; not tested against people not usually resident, who are in no population count."),
      ratioRows(z, {
        rows: ROWS.map(([k, name]) => ({
          name, colour: colourOf(k),
          main: [fig(`bench.${k}.2020-2025`).low, fig(`bench.${k}.2020-2025`).high],
          all: [fig(`benchAll.${k}.2020-2025`).low, fig(`benchAll.${k}.2020-2025`).high],
          text: range(`bench.${k}.2020-2025`)
        })),
        max: 3, width: size === "portrait" ? 520 : 640, nameWidth: size === "portrait" ? 290 : 280
      }),
      para(z, { fontSize: `${z.small - 1}px`, color: C.muted, lineHeight: 1.3  },
        `Ratio to the age and sex benchmark, 2020 to 2025, on the ${BOTH_BASES}. Solid: main model, with its range printed. Faint: every sensitivity. Coloured only where every sensitivity agrees. Line at 1: what age and sex predict. Violence, and so the seven-group total, is left out: its police computer count breaks in 2023.`)
    );
  cards.push({
    name: "07-offence-groups-against-benchmark",
    kicker: "Convictions by nationality, 2020 to 2025",
    title: "Theft below on every measure; one sexual assault code above for usual residents",
    body,
    source: ANALYSIS_LINE("Tables 1A to 6A and 1C to 6C"),
    figures: ROWS.flatMap(([k]) => [`bench.${k}.2020-2025`, `benchAll.${k}.2020-2025`]),
    post: "Conviction occasions under a foreign nationality against age and sex, 2020 to 2025: theft below on every measure; sexual assault on a female above for usual residents, not tested against people not usually resident; the rest not distinguishable from 1.",
  });
}

// 9. The violence break.
{
  const years = [2020, 2021, 2022, 2023, 2024, 2025];
  const rows = years.map((y) => ({ label: String(y), a: hv(`fault.violence.pnc.${y}`).value, b: hv(`fault.violence.courts.${y}`).value }));
  const max = Math.max(...rows.flatMap((r) => [r.a, r.b]));
  const k = (v) => `${Math.round(v / 1000)}k`;
  const body = (z, size) =>
    col({ gap: "16px" },
      pairedBars(z, { rows, max, height: size === "portrait" ? 560 : 190, colourA: C.above, colourB: C.accent, labelA: "Police National Computer, conviction occasions", labelB: "Courts data, defendants convicted", fmtA: (r) => k(r.a), fmtB: (r) => k(r.b) }),
      para(z, { fontSize: `${z.small}px`, color: C.muted, lineHeight: 1.3  },
        "Violence against the person. Two different counts side by side, bars from zero, in thousands. From 2023 the police computer count falls while the courts count rises; neither source explains it. Sexual offences show no such break.")
    );
  cards.push({
    name: "09-violence-break",
    kicker: "A fault in the release",
    title: "The police computer's violence count breaks in 2023",
    body,
    source: "Source: Ministry of Justice, PNC conviction data by Nationality Adhoc 2020-2025, Tables 1A to 6A, 18 December 2026; Criminal Justice Statistics Quarterly: December 2025, Outcomes by Offence data, updated 29 June 2026.",
    figures: years.flatMap((y) => [`fault.violence.pnc.${y}`, `fault.violence.courts.${y}`]),
    post: "The Ministry of Justice's police computer count of violence convictions falls from 2023 while its own courts data rise. Until that is explained, the 2023 to 2025 violence figures cannot be used for a trend.",
    caveat: "Bar labels round to the nearest thousand from the figures listed."
  });
}

// 10. Five against ten.
{
  const body = (z, size) =>
    col({ gap: `${size === "portrait" ? 30 : 14}px` },
      row({ gap: `${size === "portrait" ? 40 : 60}px` },
        col({ gap: "4px" }, text({ fontFamily: "Source Serif 4", fontWeight: 600, fontSize: `${z.big}px`, color: C.accent, lineHeight: 1 }, h("ico.threshold")),
          para(z, { fontSize: `${z.small}px`, color: C.muted, width: `${size === "portrait" ? 400 : 420}px`, lineHeight: 1.3  }, "Numbers below this: the personal information exemption applied, the Commissioner's decision found")),
        col({ gap: "4px" }, text({ fontFamily: "Source Serif 4", fontWeight: 600, fontSize: `${z.big}px`, color: C.above, lineHeight: 1 }, h("release.threshold")),
          para(z, { fontSize: `${z.small}px`, color: C.muted, width: `${size === "portrait" ? 400 : 420}px`, lineHeight: 1.3  }, "Counts below this are suppressed in the release"))
      ),
      para(z, { fontSize: `${z.body}px`, color: C.text, lineHeight: 1.35  },
        `The Information Commissioner's decision of ${ICO.date} (${ICO.reference}) found that section 40(2), the personal information exemption, applied only to numbers below ${show("ico.threshold")}. The Commissioner's page lists that decision as under appeal (${ICO.tribunal}).`),
      para(z, { fontSize: `${z.body}px`, color: C.text, lineHeight: 1.35  },
        `In the workbook, ${h("fault.cells.suppressed")} of ${h("fault.cells.total")} cells are suppressed. The release does not mention the decision or the appeal.`)
    );
  cards.push({
    name: "10-five-against-ten",
    kicker: "What was withheld",
    title: `The Commissioner found the personal information exemption covered numbers below ${show("ico.threshold")}. The release suppresses below ${show("release.threshold")}.`,
    body,
    source: `Source: Information Commissioner's Office, decision notice ${ICO.reference}, ${ICO.date}; Ministry of Justice, PNC conviction data by Nationality Adhoc 2020-2025, information sheet and data tables, 18 December 2026.`,
    figures: ["ico.threshold", "release.threshold", "fault.cells.suppressed", "fault.cells.total", `Decision notice ${ICO.reference}, ${ICO.date}; tribunal reference ${ICO.tribunal} (from the Commissioner's own summary page)`],
    post: `The Information Commissioner's decision of ${ICO.date} found the personal information exemption applied only to numbers below ${show("ico.threshold")}; it is listed as under appeal. The Ministry of Justice's convictions by nationality release suppresses below ${show("release.threshold")}.`,
    caveat: "Worded as the decision's finding on one exemption, never as an order or as what may be withheld: the summary page confirms the finding, and the step and its deadline come only from a third-party copy of the notice. The card does not say the release answers the decision."
  });
}

// 11. Unknown nationality.
{
  const years = [2020, 2021, 2022, 2023, 2024, 2025];
  const rows = years.map((y) => ({ label: String(y), a: hv(`fault.unknown.sexual.${y}`).value, b: hv(`fault.unknown.all7.${y}`).value }));
  const body = (z, size) =>
    col({ gap: "16px" },
      pairedBars(z, { rows, max: 10, height: size === "portrait" ? 560 : 190, colourA: C.above, colourB: C.accent, labelA: "Sexual offences", labelB: "All seven offence groups", fmtA: (r) => fmt(r.a, "percent", 1), fmtB: (r) => fmt(r.b, "percent", 1) }),
      para(z, { fontSize: `${z.small}px`, color: C.muted, lineHeight: 1.3  },
        "Share of conviction occasions with nationality recorded as Unknown, by year, bars from zero. The Ministry says Unknown may include UK and foreign nationals, so every sexual offence share on this site is given as a range.")
    );
  cards.push({
    name: "11-unknown-nationality",
    kicker: "A fault in the release",
    title: "Nationality unknown far more often for sexual offences",
    body,
    source: PNC_LINE("Tables 1A to 6A"),
    figures: years.flatMap((y) => [`fault.unknown.sexual.${y}`, `fault.unknown.all7.${y}`]),
    post: "In every year from 2020 to 2025, nationality was recorded as Unknown on a larger share of sexual offence conviction occasions than of all seven offence groups together. That widens the range on any sexual offence share."
  });
}

/* ---------------------------------------------------------------------------------------------- */
/* Render and write cards.md                                                                       */
/* ---------------------------------------------------------------------------------------------- */

const dash = /—|–|&mdash;|&ndash;| - /;
const md = [];
md.push("# Convictions by nationality: social cards, 18 December 2026", "");
md.push(`Generated by \`node scripts/build/convictions-cards.mjs\` from the figure record (src/lib/convictions-figures.ts). Every figure named below was reproduced twice by the analysis; the script refuses any other. Each card is written at 1080x1350 and 1200x675.`, "");
md.push("Every card carries: the source line, \"Conviction occasions, not people.\", the site address, and no publisher name.", "");

const RENDER_WAITING = process.argv.includes("--include-waiting");
for (const card of cards) {
  used.clear();
  const files = [];
  for (const size of ["portrait", "landscape"]) {
    const tree = frame(size, card);
    files.push(card.wait && !RENDER_WAITING ? join(OUT, `${card.name}-${SIZES[size].w}x${SIZES[size].h}.png`) : await render(card.name, size, tree));
  }
  const post = card.post.replace(/\s+/g, " ").trim();
  if ([...post].length > 270) throw new Error(`${card.name}: post text is ${[...post].length} characters`);
  for (const t of [card.title, post, card.source]) if (dash.test(t)) throw new Error(`${card.name}: dash in "${t}"`);
  md.push(`## ${card.name}`, "");
  md.push(`**Headline:** ${card.title}`, "");
  md.push(`**Files:** ${files.map((f) => f.split("/").pop()).join(", ")}`, "");
  md.push("**Figures:**", "");
  for (const item of card.figures) {
    if (item.includes(" ") || item.includes(":")) {
      md.push(`- ${item}`);
      continue;
    }
    const f = fig(item);
    const shown = f.low !== undefined && f.value !== undefined ? withRange(item) : f.low !== undefined ? range(item) : show(item);
    const s = f.source;
    md.push(`- ${shown}: ${f.label}${f.population ? `, ${f.population}` : ""}. Checked: ${f.checked}. Source: ${[s.publisher, s.title, s.table, s.edition].filter(Boolean).join(", ")}.`);
  }
  md.push("", `**Source line on the card:** ${card.source}`, "");
  md.push(`**Post text (${[...post].length} characters):** ${post}`, "");
  if (card.caveat) md.push(`**Note:** ${card.caveat}`, "");
}

writeFileSync(join(OUT, "cards.md"), md.join("\n") + "\n");
console.log(`Wrote ${cards.length * 2} cards and cards.md to ${OUT}`);

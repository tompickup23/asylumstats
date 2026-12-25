/**
 * Draws a share card (src/lib/league-tables/cards.ts) as a 1080 by 1350 PNG with Satori
 * and resvg. Layout after the prototype in docs/social/asylum-stats-cards (tompickup.co.uk):
 * topic and date along the top, serif title, the unit as subtitle, ranked bars from zero
 * with the leader brighter, a dashed UK reference where there is one, the notes, then the
 * lockup. Colours and fonts are the site's own (theme.ts). Nothing here types a figure.
 */
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { CARD_HEIGHT, CARD_WIDTH, type ShareCard } from "../league-tables/cards";
import { COLORS, MARK_URI, cardFonts } from "./theme";

type Node = { type: string; props: Record<string, unknown> };
const div = (style: Record<string, unknown>, children?: unknown): Node => ({ type: "div", props: { style: { display: "flex", ...style }, children } });

const PAD_X = 56;
const INNER = CARD_WIDTH - PAD_X * 2;
const TITLE_PX = 50;
const NOTE_PX = 20;
const REF_LABEL_H = 64;

/** Rough line counts, to give the chart the height the text leaves. Source Sans averages about half an em. */
const lines = (text: string, px: number, width = INNER, em = 0.5) => Math.max(1, Math.ceil((text.length * px * em) / width));

function chartHeight(card: ShareCard): number {
  const header = 52 + 34 + 20;
  const title = lines(card.title, TITLE_PX, INNER, 0.52) * TITLE_PX * 1.12 + 26;
  const subtitle = 28 * 1.3 + 10;
  const notes = card.notes.reduce((total, note) => total + lines(`${note.lead}  ${note.text}`, NOTE_PX) * NOTE_PX * 1.35, 0) + 8 * card.notes.length;
  const footer = 24 + 64 + 52;
  const gaps = 28 + 28;
  return CARD_HEIGHT - header - title - subtitle - notes - footer - gaps - (card.reference ? REF_LABEL_H : 0);
}

function chart(card: ShareCard): Node {
  const available = chartHeight(card);
  const rowH = Math.max(30, Math.min(64, Math.floor(available / card.rows.length)));
  const barH = Math.round(rowH * 0.62);
  const longest = Math.max(...card.rows.map((r) => r.label.length));
  const font = Math.max(18, Math.min(28, Math.round(rowH * 0.5)));
  const labelFont = Math.max(17, Math.min(font, Math.floor(330 / (longest * 0.5))));
  const rankW = Math.round(font * 2.3);
  const labelW = rankW + 12 + Math.min(330, Math.ceil(longest * labelFont * 0.5) + 8);
  const valueW = Math.max(...card.rows.map((r) => r.display.length)) * font * 0.56 + 24;
  const barArea = INNER - labelW - 16 - valueW;
  const scale = Math.max(...card.rows.map((r) => r.value), card.reference?.value ?? 0) || 1;
  const x = (value: number) => Math.max(value > 0 ? 2 : 0, Math.round((value / scale) * barArea));
  const height = rowH * card.rows.length + (card.reference ? REF_LABEL_H : 0);

  const ref = card.reference;
  const refX = ref ? labelW + 16 + x(ref.value) : 0;
  const dashes = ref ? Array.from({ length: Math.floor(height / 14) }, (_, i) => div({ position: "absolute", left: refX, top: i * 14, width: 3, height: 7, backgroundColor: COLORS.muted })) : [];
  const refLabel = ref
    ? [div({ position: "absolute", left: refX + 10, top: 2, flexDirection: "column", fontSize: 22, lineHeight: 1.15, color: COLORS.muted }, [div({}, ref.label), div({}, ref.display)])]
    : [];

  const rows = card.rows.map((row, i) => {
    const lead = i === 0;
    return div({ height: rowH, alignItems: "center", width: INNER }, [
      div({ width: rankW, justifyContent: "flex-end", fontSize: font, color: COLORS.muted }, row.rank),
      div({ width: labelW - rankW, paddingLeft: 12, fontSize: labelFont, color: COLORS.text }, row.label),
      div({ width: 16 }),
      div({ width: x(row.value), height: barH, backgroundColor: lead ? COLORS.accent : COLORS.accentDeep }),
      div({ paddingLeft: 6, paddingRight: 6, fontSize: font, fontWeight: lead ? 600 : 400, color: COLORS.text, backgroundColor: COLORS.ground }, row.display)
    ]);
  });

  return div({ flexGrow: 1, alignItems: "center", justifyContent: "center", width: INNER }, [
    div({ position: "relative", flexDirection: "column", width: INNER, height }, [
      ...dashes,
      ...refLabel,
      // Positioned, so it paints above the dashed line: bars and value backings cover it.
      div({ position: "relative", flexDirection: "column", marginTop: ref ? REF_LABEL_H : 0 }, rows)
    ])
  ]);
}

function tree(card: ShareCard): Node {
  return div(
    { width: CARD_WIDTH, height: CARD_HEIGHT, boxSizing: "border-box", flexDirection: "column", padding: `52px ${PAD_X}px 52px`, background: COLORS.ground, fontFamily: "Source Sans 3", color: COLORS.text },
    [
      div({ justifyContent: "space-between", alignItems: "center", paddingBottom: 20, borderBottom: `2px solid ${COLORS.rule}` }, [
        div({ fontSize: 22, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: COLORS.accent }, card.kicker),
        div({ fontSize: 24, color: COLORS.muted }, card.date)
      ]),
      div({ marginTop: 26, fontFamily: "Source Serif 4", fontWeight: 600, fontSize: TITLE_PX, lineHeight: 1.12 }, card.title),
      div({ marginTop: 10, fontSize: 28, lineHeight: 1.3, color: COLORS.muted }, card.subtitle),
      div({ marginTop: 28, marginBottom: 28, flexGrow: 1 }, [chart(card)]),
      div(
        { flexDirection: "column", gap: 8, fontSize: NOTE_PX, lineHeight: 1.35, color: COLORS.muted },
        card.notes.map((note) =>
          div({ display: "block" }, [
            { type: "span", props: { style: { fontWeight: 600, color: COLORS.text }, children: `${note.lead}\u00a0 ` } },
            { type: "span", props: { children: note.text } }
          ])
        )
      ),
      div({ marginTop: 24, paddingTop: 24, borderTop: `2px solid ${COLORS.rule}`, justifyContent: "space-between", alignItems: "center" }, [
        div({ alignItems: "center", gap: 16 }, [
          { type: "img", props: { src: MARK_URI, width: 64, height: 64 } },
          div({ fontFamily: "Source Serif 4", fontWeight: 600, fontSize: 36 }, "asylumstats")
        ]),
        div({ fontSize: 30, fontWeight: 600, color: COLORS.accent }, "asylumstats.co.uk")
      ])
    ]
  );
}

export async function renderShareCard(card: ShareCard): Promise<Uint8Array> {
  const svg = await satori(tree(card) as Parameters<typeof satori>[0], { width: CARD_WIDTH, height: CARD_HEIGHT, fonts: cardFonts() });
  const png = new Resvg(svg, { fitTo: { mode: "width", value: CARD_WIDTH } }).render().asPng();
  return new Uint8Array(png);
}

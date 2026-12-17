/**
 * Output templates: canvas size and the type size of every text element, in SVG user
 * units. The idea is the UK Demographics map templates (ukdemographics
 * src/lib/map/templates.ts): one drawing, laid out per surface.
 *
 * inline is the site chart, and since 0.8.0 it is two drawings, not one scaled drawing
 * (docs/CHARTS-TWO-DRAWINGS.md): phone, 343 units wide, the 375 px screen's column less
 * its margins, and desk, 640 units wide, the 40rem column of .ek-figure. Each is drawn in
 * units that print one for one with CSS pixels at its own width, so its sizes are the
 * printed sizes: values at 16, names and labels at 15, axis and source at 13 on the phone
 * and 14 on the desk, the title at 17. The page shows one with a container query and
 * neither drawing grows past its own width, so no chart text prints larger than the body
 * (17 px). Each height follows its content. "inline" itself is not a drawing: it asks for
 * the pair, and a single drawing is "phone" or "desk".
 *
 * og (1200x630) and portrait (1080x1350) are the cards, in the estate post card grammar
 * (clawd briefings/uk-network-brand/BRAND-SYSTEM-2026-08-23.md section 5b): the ground, an
 * accent rule along the top, the lockup top left, one message, and a footer rule with the
 * domain in the accent on the left and the source with its date on the right. Cards are
 * always drawn in hex for the dark theme, since the ground is dark. Portrait sizes follow
 * the brand build's postcard (build.mjs postcardTree) at 1080 wide: the lockup name at 36,
 * the footer at 30, and nothing that carries meaning under 30.
 *
 * thumb (160x64) is the task card thumbnail of the A5 front door: marks only, no text at all,
 * and aria-hidden, since the card's own words carry the meaning. Only charts with a
 * marks only form draw it (ZeroBar, Waffle, BillAnatomy, PositionStrip); the rest throw.
 * It is not in TEMPLATE_KEYS, which lists the templates every chart draws.
 *
 * Next templates (not built yet): story 1080x1920, A4 print, and the 16x9 and 9x16 film
 * frames.
 */
export type TemplateKey = "inline" | "phone" | "desk" | "og" | "portrait" | "thumb";
/** The two drawings of an inline chart. */
export type DrawingKey = "phone" | "desk";
export declare const DRAWING_KEYS: DrawingKey[];
/**
 * The drawings every chart makes: the inline pair's two, then the cards. The thumb is only
 * for charts with a marks only form. "inline" is not here: it names the pair, not a drawing.
 */
export declare const TEMPLATE_KEYS: TemplateKey[];
/** The card templates, in the order a card set renders them. */
export declare const CARD_KEYS: TemplateKey[];
export interface Template {
    key: TemplateKey;
    W: number;
    /** Fixed height, or 0 when the height follows the content. */
    H: number;
    pad: number;
    /** Draw the brand row and footer rule, on the ground. */
    card: boolean;
    /** Marks only: no text, no title elements, aria-hidden. */
    thumb?: boolean;
    /** Cards wider than tall put a chart's key beside the plot; the rest put it below. */
    keyBeside: boolean;
    /**
     * The phone drawing (0.8.0): a form lays out for a narrow column here, not only smaller:
     * labels above bars, fewer ticks, keys stacked beneath, one column of annotation.
     */
    narrow?: boolean;
    /** The smallest size any text that carries meaning may take, checked on every card. */
    minText: number;
    font: {
        brand: number;
        title: number;
        label: number;
        value: number;
        axis: number;
        source: number;
        stat: number;
        statLabel: number;
        perspective: number;
    };
    /** Natural plot height for charts that have no intrinsic height. */
    plotH: number;
}
export declare const TEMPLATES: Record<Exclude<TemplateKey, "inline">, Template>;

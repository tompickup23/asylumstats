/**
 * DatedTimeline: a row of dated marks against today, each with a label and a source, and
 * no line joining them (K4 of the Council Intel kit upgrade plan, 11 November 2026; stage
 * 2.7 of the go live plan of 14 November 2026). Built for the lead's fortnight (P4) and
 * budget season (P13), which are both dates against today.
 *
 * The chart draws only the dates it is given. It never computes, infers or rounds a date:
 * today is the caller's too, given as an ISO date, so the same request draws the same
 * picture on any day. Dates are placed in proportion to time between the earliest and the
 * latest of the dates and today; that is placement, and no count of days is printed.
 *
 * Past and future are told apart three ways, none of them colour alone: the shape (a
 * hollow ring for a date gone by, a filled dot for a date ahead, a diamond for a date that
 * is today), the side the words sit on (a past date's words to the left of its mark, a
 * future date's to the right, so neither crosses the today rule), and a key in words. The
 * table twin says Past, Today or Ahead on every row, with the row's own source.
 *
 * Close dates never overlap: each day takes the first lane down where its mark and words
 * are clear of every other. Dates given for the same day share one mark and one printed
 * date, with each one's words starting a line of their own beneath it and a small gap
 * between them, so a crowded fortnight costs a line a date rather than a lane a date.
 * Words wrap within LABEL_WIDTH of the plot. The today rule is drawn in the gaps between
 * the lanes' words. With no dates the chart draws no marks and says Not held.
 *
 * The height follows the content and has no setting: the type is at the inline template's
 * sizes, so the drawing stays readable in a phone column, and the layout above is what
 * keeps it short. LABEL_WIDTH and ITEM_GAP were set on 19 November 2026 from the six
 * Council Intel demo councils' fortnights (Kirklees 1,865 units tall before, 1,586 after;
 * Lancashire 1,581 to 1,178), a recommendation awaiting Tom's confirmation.
 */
import { type Source } from "../figures/figures.js";
import { type ChartOptions, type ChartOutput } from "./frame.js";
export interface DatedEvent {
    /** The date as published, ISO 8601 with no time: "2027-02-12". */
    date: string;
    /** What happens on the date, in the publisher's words or a plain paraphrase. */
    label: string;
    /** Where the date is published, in the figure record's source shape. */
    source: Source;
    /** True for test and demo data. The caption then says so first. */
    fixture?: boolean;
}
export interface DatedTimelineOptions extends ChartOptions {
    /** The dates to draw, in any order; drawn by date, ties in the order given. Empty draws Not held. */
    events: DatedEvent[];
    /** Today, as an ISO date. The caller's, never the kit's clock. */
    today: string;
    /** A sentence under Not held when there are no dates: why none is held. */
    notHeldNote?: string;
    /**
     * The word for today, default "Today". A pack built on one day and read on another may
     * call it what it is ("Pack built"), so the drawing never claims to know the reader's day.
     */
    todayLabel?: string;
}
export type Tense = "past" | "today" | "ahead";
/** The words the key and the table twin use for each tense. */
export declare const TENSE_WORDS: Record<Tense, string>;
/** The widest a date's words may wrap to, as a share of the plot's width. */
export declare const LABEL_WIDTH = 0.94;
/** The space, in units, between the words of two dates given for the same day. */
export declare const ITEM_GAP = 6;
/** The day number of a strict ISO date, or undefined when the text is not one ("2027-02-30" is not). */
export declare function isoDay(v: unknown): number | undefined;
/** "2027-02-12" as "12 February 2027". The digits as given, the month by name. */
export declare function longDate(iso: string): string;
/** Problems with the request, as plain sentences. Empty when it can be drawn. */
export declare function timelineProblems(o: Pick<DatedTimelineOptions, "events" | "today" | "todayLabel">): string[];
/** DatedTimeline, drawn as the inline pair unless a card, a thumb or one drawing is asked for. */
export declare const datedTimeline: (o: DatedTimelineOptions) => ChartOutput;

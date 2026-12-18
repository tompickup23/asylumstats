export type Cfg = {
    id: string;
    unit: {
        one: string;
        many: string;
    };
    rankBy: string;
    cut: number;
    measures: {
        key: string;
        label: string;
        full: string;
        noun: string;
        kind: string;
        better: string;
        words: [string, string];
    }[];
    filters: string[];
    placeImage: string;
    placePath: string;
    ranksWithin: boolean;
    previous: string;
    edition: string;
    source: string;
};
export type Row = {
    el: HTMLTableRowElement;
    id: string;
    name: string;
    s: string;
    v: (number | null)[];
    k: (number | null)[];
    g: Record<string, string | undefined>;
    a: number;
};
declare const fold: (s: string) => string;
declare const ord: (n: number) => string;
declare const nf: (n: number) => string;
export { ord, nf, fold };
/** What the part loaded on first use is given. */
export type Ctx = {
    cfg: Cfg;
    st: {
        m: number;
        dir: string;
        name: number;
        q: string;
        f: Record<string, string>;
        pin: string;
        cmp: string[];
    };
    rows: Row[];
    byId: Map<string, Row>;
    sec: HTMLElement;
    doc: Document;
    win: Window;
    say(t: string): void;
    write(): void;
    rankOf(r: Row, i: number): number | null;
    ranked(i: number): number;
    order(): Row[];
    act(a: string): HTMLButtonElement;
    $: <T extends Element>(s: string) => T | null;
    you: HTMLElement;
    status: HTMLElement;
};
export declare function enhanceLeague(sec: HTMLElement, win?: Window): void;
export declare function enhanceLeagues(doc?: Document): void;

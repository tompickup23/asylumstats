export type Box = {
    x: number;
    y: number;
    code: string;
    el?: Element;
};
type Dir = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";
/** The nearest box from `from` in a direction: along the axis first, sideways counting double. */
export declare function nearest(boxes: Box[], from: Box, dir: Dir): Box | undefined;
/**
 * Where each arrow key goes from each area. Nearest alone can leave an area no arrow reaches
 * (Test Valley, between Winchester and Wiltshire, on the national map), so any area left out
 * is put on the way between the reached area closest to it and that area's next one in the
 * same direction; each pass reaches one more area and loses none, so every area is reachable
 * from the first.
 */
export declare function arrowGraph(boxes: Box[]): Map<string, Partial<Record<Dir, Box>>>;
export declare function enhanceMap(fig: HTMLElement, win?: Window): void;
/** Enhances every kit map on the page. */
export declare function enhanceMaps(root?: ParentNode, win?: Window): void;
export {};

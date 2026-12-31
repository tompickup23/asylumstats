/**
 * What the council lookups on the homepage and /places/ share: one read of /search-index.json,
 * and a second look at the box when it arrives.
 *
 * The index carries four kinds of entry (place, region, finding and page) and only places have
 * an areaName. Everything else is dropped here, so no lookup can trip over it.
 */
export interface PlaceEntry {
  kind: "place";
  areaCode: string;
  areaName: string;
  regionName: string;
  supportedAsylum: number;
  supportedAsylumRate: number | null;
  wbiNow?: number | null;
  wbi2051?: number | null;
}

let placesPromise: Promise<PlaceEntry[]> | null = null;

function loadPlaces(): Promise<PlaceEntry[]> {
  placesPromise ??= fetch("/search-index.json")
    .then((response) => response.json())
    .then((entries: Array<{ kind?: string; areaName?: unknown }>) =>
      entries.filter((entry): entry is PlaceEntry =>
        entry.kind === "place" && typeof entry.areaName === "string"));
  return placesPromise;
}

/**
 * Run `lookUp` on every keystroke, and once more when the list arrives if the reader typed
 * before it did. Without the second run, a council typed on a slow connection showed nothing
 * until another key was pressed.
 */
export function bindPlaceLookup(input: HTMLInputElement, lookUp: (places: PlaceEntry[]) => void): void {
  let places: PlaceEntry[] | null = null;
  let typedEarly = false;

  input.addEventListener("input", () => {
    if (places === null) typedEarly = true;
    lookUp(places ?? []);
  });

  // Only a failed read is ignored. An error inside lookUp still reaches the console.
  loadPlaces().then((loaded) => {
    places = loaded;
    if (typedEarly) lookUp(loaded);
  }, () => {});
}

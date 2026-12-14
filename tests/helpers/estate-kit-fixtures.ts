// Fixture figures and helpers for the Estate Kit render tests (tests/estate-kit-forms.test.ts
// and tests/astro/estate-kit-components.test.ts). Every record is marked fixture, so the kit
// prints "Fixture, not a published figure." on each caption. No real figure is held here.
import type { AreaFeature } from "../../src/vendor/estate-kit/dist/src/index.js";

export const source = (table: string) => ({
  publisher: "Fixture publisher",
  title: "Fixture document",
  table,
  edition: "December 2026"
});

export const tenAreas = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf", "Hotel", "India", "Juliet"];

export const figures = {
  "fx.visits.by_year": {
    kind: "series", axis: "category", label: "Enforcement visits", unit: "count", fixture: true,
    source: source("Table 1"),
    points: [
      { label: "2021", value: 120 },
      { label: "2022", value: 340 },
      { label: "2023", value: 410 },
      { label: "2024", value: 600 }
    ]
  },
  // 2022 was not published: the record leaves it out, because the kit refuses a null point.
  "fx.arrests.by_year": {
    kind: "series", axis: "category", label: "Arrests", unit: "count", fixture: true,
    source: source("Table 2"),
    points: [
      { label: "2021", value: 40 },
      { label: "2023", value: 95 },
      { label: "2024", value: 130 }
    ]
  },
  "fx.penalties.total": {
    kind: "value", label: "Civil penalties issued", unit: "count", fixture: true, value: 2500, source: source("Table 3")
  },
  "fx.penalties.value": {
    kind: "value", label: "Value of civil penalties issued", unit: "gbp", fixture: true, value: 90000000, source: source("Table 3")
  },
  "fx.sector.food": { kind: "value", label: "Food and drink", unit: "count", fixture: true, value: 700, source: source("Table 4") },
  "fx.sector.retail": { kind: "value", label: "Retail", unit: "count", fixture: true, value: 300, source: source("Table 4") },
  "fx.sector.carwash": { kind: "value", label: "Car washes", unit: "count", fixture: true, value: 150, source: source("Table 4") },
  "fx.sector.unknown": { kind: "value", label: "Not recorded", unit: "count", fixture: true, value: null, source: source("Table 4") },
  "fx.rate.class": {
    kind: "series", axis: "category", label: "Visits per 100,000 residents", unit: "rate", dp: 1, fixture: true,
    source: source("Table 5"),
    points: tenAreas.map((label, i) => ({ label, value: 2 + i * 1.5 }))
  },
  "fx.rate.delta": {
    kind: "value", label: "Visits per 100,000 residents, Delta", name: "Delta", unit: "rate", dp: 1, fixture: true,
    value: 6.5, source: source("Table 5")
  },
  "fx.map.a": { kind: "value", label: "Rate, Area A", unit: "rate", dp: 1, fixture: true, value: 3.2, source: source("Table 5") },
  "fx.map.b": { kind: "value", label: "Rate, Area B", unit: "rate", dp: 1, fixture: true, value: 11.8, source: source("Table 5") },
  "fx.map.c": { kind: "value", label: "Rate, Area C", unit: "rate", dp: 1, fixture: true, value: null, source: source("Table 5") }
};


/** A small lon/lat square, drawn the way GeoJSON from the ONS boundary service arrives. */
export function square(code: string, name: string, lon: number, lat: number): AreaFeature {
  const d = 0.4;
  return {
    type: "Feature",
    properties: { code, name },
    geometry: { type: "Polygon", coordinates: [[[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d], [lon, lat]]] }
  };
}

/** What the site's meta CSP (BaseLayout.astro) would block in an inline chart. */
export function cspProblems(html: string): string[] {
  const problems: string[] = [];
  if (/<script\b/i.test(html)) problems.push("script element");
  if (/\son[a-z]+\s*=/i.test(html)) problems.push("inline event handler");
  if (/javascript:/i.test(html)) problems.push("javascript: URL");
  if (/<(iframe|object|embed)\b/i.test(html)) problems.push("frame or object");
  // img-src allows 'self', data: and https:, so only a plain http image would fail.
  if (/(?:href|src)\s*=\s*"http:\/\//i.test(html)) problems.push("plain http resource");
  if (/url\(\s*["']?https?:/i.test(html)) problems.push("remote url() in style");
  return problems;
}

#!/usr/bin/env node
/**
 * Council outlines for the Estate Kit AreaMap on /illegal-working/: Office for National
 * Statistics, Local Authority Districts (May 2026) Boundaries UK BSC, from the ONS ArcGIS
 * feature service, in longitude and latitude, generalised by the service (0.005 degrees,
 * three decimal places) so the drawn map stays small. Illustrative outlines, not legal
 * boundaries. Joined to the site's councils by exact code only; the script stops if any
 * council in the Home Office local authority table has no outline, or the reverse.
 *
 *   node scripts/fetch/fetch-lad-boundaries.mjs
 *
 * Writes data/canonical/ons_geography/lad26-uk-bsc.json (committed): the source record and
 * the features, each with properties { code, name }.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = resolve(ROOT, "data/canonical/ons_geography/lad26-uk-bsc.json");
const SERVICE =
  "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_May_2026_Boundaries_UK_BSC/FeatureServer/0";
const OFFSET = 0.005;
const PRECISION = 3;
const query =
  `${SERVICE}/query?where=1%3D1&outFields=LAD26CD%2CLAD26NM&returnGeometry=true&outSR=4326` +
  `&geometryPrecision=${PRECISION}&maxAllowableOffset=${OFFSET}&f=geojson`;

const response = await fetch(query, { headers: { "user-agent": "asylumstats-data-fetch" } });
if (!response.ok) throw new Error(`${response.status} for ${query}`);
const body = await response.text();
const geo = JSON.parse(body);
if (!Array.isArray(geo.features) || geo.features.length === 0) throw new Error("The service returned no features");
if (geo.exceededTransferLimit) throw new Error("The service paged the result; fetch the rest before using it");

const live = JSON.parse(readFileSync(resolve(ROOT, "src/data/live/local-route-latest.json"), "utf8"));
const councils = new Set(live.areas.map((area) => area.areaCode));
const features = geo.features
  .map((feature) => ({
    type: "Feature",
    properties: { code: feature.properties.LAD26CD, name: feature.properties.LAD26NM },
    geometry: feature.geometry
  }))
  .sort((a, b) => a.properties.code.localeCompare(b.properties.code));
const drawn = new Set(features.map((feature) => feature.properties.code));
const noOutline = [...councils].filter((code) => !drawn.has(code));
const notCouncil = [...drawn].filter((code) => !councils.has(code));
if (noOutline.length || notCouncil.length) {
  throw new Error(`Codes do not match. No outline: ${noOutline.join(", ") || "none"}. Not a council here: ${notCouncil.join(", ") || "none"}`);
}

mkdirSync(dirname(OUT), { recursive: true });
const record = {
  source: {
    publisher: "Office for National Statistics",
    title: "Local Authority Districts (May 2026) Boundaries UK BSC",
    edition: "May 2026",
    landing: "https://www.data.gov.uk/dataset/811be825-44a9-427d-bf7f-c34c75f616ef/local-authority-districts-may-2026-boundaries-uk-bsc",
    service: SERVICE,
    query,
    retrieved: new Date().toISOString().slice(0, 10),
    sha256: createHash("sha256").update(body).digest("hex"),
    licence: "Open Government Licence v3.0",
    credit:
      "Contains OS data © Crown copyright and database right 2026. Contains National Statistics data © Crown copyright and database right 2026.",
    method: `All UK features. Generalised by the service at ${OFFSET} degrees, ${PRECISION} decimal places. Illustrative outlines, not legal boundaries. Joined by exact code only.`
  },
  type: "FeatureCollection",
  features
};
writeFileSync(OUT, `${JSON.stringify(record)}\n`);
console.log(`${features.length} council outlines written to ${OUT.replace(`${ROOT}/`, "")}`);

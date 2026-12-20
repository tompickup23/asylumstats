import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { REFUSAL_MAX_AGE_DAYS, REFUSED_EXIT_CODE, botCheckTitle, refusalStatus, refusalVerdict } from "../lib/fetch-refusal.mjs";

const rawDir = path.resolve("data/raw/regional_sources");
const manifestDir = path.resolve("data/raw/manifests");

const mediaUrl =
  "https://northwestrsmp.org.uk/wp-json/wp/v2/media?per_page=100&search=North%20West%20Public&_fields=id,date,date_gmt,title,mime_type,source_url,media_details";
const pageUrl =
  "https://northwestrsmp.org.uk/wp-json/wp/v2/pages?slug=data-and-insights&per_page=1&_fields=id,modified,slug,link,title,content";
const pageDownloads = [
  {
    fileName: "migration-yorkshire-statistics.html",
    sourceUrl: "https://www.migrationyorkshire.org.uk/statistics"
  },
  {
    fileName: "migration-yorkshire-refugee-dashboard.html",
    sourceUrl: "https://www.migrationyorkshire.org.uk/statistics/refugee-and-asylum-seeker-dashboard"
  },
  {
    fileName: "migration-yorkshire-ukraine-dashboard.html",
    sourceUrl: "https://www.migrationyorkshire.org.uk/statistics/ukraine-data-dashboard"
  },
  {
    fileName: "migration-yorkshire-euss-dashboard.html",
    sourceUrl: "https://www.migrationyorkshire.org.uk/statistics/european-union-settlement-scheme-dashboard"
  },
  {
    fileName: "nemp-data-page.html",
    sourceUrl: "https://www.nemp.org.uk/data/"
  },
  {
    fileName: "migration-observatory-local-data-guide.html",
    sourceUrl: "https://migrationobservatory.ox.ac.uk/projects/local-data-guide/"
  }
];

// Bounded, and it has to be. On 17 August www.wsmp.wales accepted the connection and then
// said nothing for 133 seconds before curl gave up, and that one hung request took down the
// entire Monday data refresh. Fifteen seconds to connect, ninety in total, two retries: a
// host that is genuinely there answers well inside that, and one that is not fails fast
// enough to be a line in a log rather than the end of the run. `-f` so an error page is
// never saved as though it were content; a silently stored 403 is worse than a red run.
// Retired 23 August 2026: www.wsmp.wales. DNS still resolves to 94.126.209.190 and nothing
// answers on 80 or 443 from this machine or from CI. The last Wayback capture of any page on
// the domain is 19 April 2026, and the Welsh Local Government Association has no replacement
// page: https://www.wlga.wales/wales-strategic-migration-partnership returns 200 but serves
// the WLGA homepage, which is a soft 404. There is nothing to repoint at, so the Wales source
// is out of the automated fetch and recorded as retired in data/manual/regional-source-watch.csv
// rather than left to redden every run. A refresh run that is always red is a refresh run
// nobody reads on the Thursday it matters.

const CURL_LIMITS = [
  "--connect-timeout", "15",
  "--max-time", "90",
  "--retry", "2",
  "--retry-delay", "3",
  "--retry-connrefused",
  "-f"
];

// A 403 or 429 means the host is up and has turned this client away, which GitHub runners
// meet often and which says nothing about the source. See scripts/lib/fetch-refusal.mjs.
// Nothing has been written when this is called from the first two requests, and nothing
// that matters has when it is called later: the manifest is only written at the end, and
// in CI the raw directory starts empty, so the marts already committed stay as they are.
function stopRefused(refusals) {
  let lastFetchedAt = null;
  try {
    lastFetchedAt = JSON.parse(readFileSync(path.join(manifestDir, "regional_sources.json"), "utf8")).generatedAt;
  } catch {
    // No manifest on record: refusalVerdict treats that as nothing to fall back on.
  }
  const { skip, ageDays } = refusalVerdict({ lastFetchedAt, now: new Date() });
  const list = refusals.map((refusal) => `  ${refusal.status}  ${refusal.sourceUrl}`).join("\n");
  if (skip) {
    console.warn(
      `\nREFUSED: ${refusals.length} regional source request(s) were turned away:\n${list}\n\n` +
        `The host answered, so this is a skip and not a failure. Regional sources keep the ` +
        `data already held (last fetched ${lastFetchedAt}, ${ageDays} day(s) ago). ` +
        `This becomes a failure once that is more than ${REFUSAL_MAX_AGE_DAYS} days old.`
    );
    process.exit(REFUSED_EXIT_CODE);
  }
  console.error(
    `\nFAIL: ${refusals.length} regional source request(s) were turned away:\n${list}\n\n` +
      (ageDays === null
        ? `There is no earlier fetch on record to fall back on.`
        : `The last fetch that worked was ${lastFetchedAt}, ${ageDays} days ago, past the ` +
          `${REFUSAL_MAX_AGE_DAYS} day limit.`) +
      ` Fetch from a connection the host accepts, repoint the source, or retire it in ` +
      `data/manual/regional-source-watch.csv.`
  );
  process.exit(1);
}

function curlJson(url) {
  let output;
  try {
    output = execFileSync("curl", ["-sS", "-L", ...CURL_LIMITS, "-A", "Mozilla/5.0", url], {
      encoding: "utf8",
      maxBuffer: 1024 * 1024 * 64
    });
  } catch (error) {
    const status = refusalStatus(error);
    if (status) {
      stopRefused([{ status, sourceUrl: url }]);
    }
    throw error;
  }

  if (output.trimStart().startsWith("<!DOCTYPE") || output.trimStart().startsWith("<html")) {
    console.warn(`WARN: ${url} returned HTML instead of JSON (possible 403/captcha). Skipping.`);
    return null;
  }
  try {
    return JSON.parse(output);
  } catch (e) {
    console.warn(`WARN: ${url} returned invalid JSON: ${e.message}. Skipping.`);
    return null;
  }
}

function downloadFile(url, destination) {
  // stderr is captured, not inherited, so a refusal can be told from a dead host. It is
  // printed on failure so the log reads as it did before.
  try {
    execFileSync("curl", ["-sS", "-L", ...CURL_LIMITS, "-A", "Mozilla/5.0", url, "-o", destination], {
      stdio: ["ignore", "inherit", "pipe"],
      encoding: "utf8",
      maxBuffer: 1024 * 1024 * 64
    });
  } catch (error) {
    if (error.stderr) {
      process.stderr.write(error.stderr);
    }
    throw error;
  }
}

function fileSha256(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function cleanText(value) {
  return String(value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&#038;", "&")
    .replaceAll("&#8211;", "-")
    .replaceAll("&#8217;", "'")
    .replaceAll("&#8220;", "\"")
    .replaceAll("&#8221;", "\"")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", "\"")
    .replace(/\s+/g, " ")
    .trim();
}

function dedupeBy(rows, getKey) {
  const seen = new Set();
  return rows.filter((row) => {
    const key = getKey(row);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function buildWorkbookFileName(document, dateCounts) {
  const publishedAt = String(document.publishedAt || "undated").slice(0, 10);
  const suffix = dateCounts.get(publishedAt) > 1 ? `-${document.id}` : "";
  return `nwrsmp-workbook-${publishedAt}${suffix}.xlsx`;
}

mkdirSync(rawDir, { recursive: true });
mkdirSync(manifestDir, { recursive: true });

const nwrsmpMedia = curlJson(mediaUrl);
const nwrsmpPage = curlJson(pageUrl);

if (nwrsmpMedia) {
  writeFileSync(path.join(rawDir, "nwrsmp-media.json"), `${JSON.stringify(nwrsmpMedia, null, 2)}\n`);
}
if (nwrsmpPage) {
  writeFileSync(path.join(rawDir, "nwrsmp-data-page.json"), `${JSON.stringify(nwrsmpPage, null, 2)}\n`);
}

const workbookDocuments = dedupeBy(
  (nwrsmpMedia || [])
    .filter(
      (item) =>
        item?.mime_type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" &&
        /north west public accessible/i.test(cleanText(item?.title?.rendered))
    )
    .map((item) => ({
      id: item.id,
      title: cleanText(item.title?.rendered),
      publishedAt: String(item.date_gmt || item.date || "").slice(0, 10),
      sourceUrl: item.source_url,
      fileSizeBytes: item.media_details?.filesize ?? null
    }))
    .sort((left, right) => right.publishedAt.localeCompare(left.publishedAt) || left.title.localeCompare(right.title)),
  (row) => `${row.title}|${row.fileSizeBytes ?? "na"}`
);

const dateCounts = new Map();
for (const document of workbookDocuments) {
  const key = document.publishedAt || "undated";
  dateCounts.set(key, (dateCounts.get(key) ?? 0) + 1);
}

const expectedWorkbookFiles = new Set(
  workbookDocuments.map((document) => buildWorkbookFileName(document, dateCounts))
);

for (const existingFile of readdirSync(rawDir)) {
  if (existingFile.startsWith("nwrsmp-workbook-") && existingFile.endsWith(".xlsx") && !expectedWorkbookFiles.has(existingFile)) {
    rmSync(path.join(rawDir, existingFile), { force: true });
  }
}

for (const document of workbookDocuments) {
  const fileName = buildWorkbookFileName(document, dateCounts);
  try {
    downloadFile(document.sourceUrl, path.join(rawDir, fileName));
  } catch (error) {
    const status = refusalStatus(error);
    if (status) {
      stopRefused([{ status, sourceUrl: document.sourceUrl }]);
    }
    throw error;
  }
}

// Attempt every page before failing on any of them. Previously the first dead host threw out
// of this loop, so a single retired site hid whether the remaining sources were still alive:
// the run was red either way and told you nothing about which one had gone. Sources that go
// dark still fail the run, they just no longer mask each other.
const downloadFailures = [];
const pageRefusals = [];
for (const page of pageDownloads) {
  try {
    downloadFile(page.sourceUrl, path.join(rawDir, page.fileName));
  } catch (error) {
    const status = refusalStatus(error);
    if (status) {
      pageRefusals.push({ status, sourceUrl: page.sourceUrl });
      continue;
    }
    console.error(`FAIL: ${page.sourceUrl} could not be fetched: ${error.message}`);
    downloadFailures.push({ fileName: page.fileName, sourceUrl: page.sourceUrl });
    continue;
  }
  // A 200 that carries a bot check page is the same refusal as a 403, and worse if kept:
  // the transform would read it as the source. See scripts/lib/fetch-refusal.mjs.
  const botCheck = botCheckTitle(readFileSync(path.join(rawDir, page.fileName), "utf8"));
  if (botCheck) {
    pageRefusals.push({ status: `bot check page ("${botCheck}")`, sourceUrl: page.sourceUrl });
  }
}

// A dead source outranks a refused one: with both, fall through to the failure report
// below. With refusals only, stop here, before the manifest is written.
if (pageRefusals.length && !downloadFailures.length) {
  stopRefused(pageRefusals);
}

const manifest = {
  generatedAt: new Date().toISOString(),
  datasetId: "regional_sources",
  mediaUrl,
  pageUrl,
  workbookCount: workbookDocuments.length,
  files: [
    {
      fileName: "nwrsmp-media.json",
      sourceUrl: mediaUrl,
      sizeBytes: statSync(path.join(rawDir, "nwrsmp-media.json")).size,
      fileSha256: fileSha256(path.join(rawDir, "nwrsmp-media.json"))
    },
    {
      fileName: "nwrsmp-data-page.json",
      sourceUrl: pageUrl,
      sizeBytes: statSync(path.join(rawDir, "nwrsmp-data-page.json")).size,
      fileSha256: fileSha256(path.join(rawDir, "nwrsmp-data-page.json"))
    },
    ...pageDownloads
      .filter((page) => !downloadFailures.some((failure) => failure.fileName === page.fileName))
      .filter((page) => !pageRefusals.some((refusal) => refusal.sourceUrl === page.sourceUrl))
      .map((page) => ({
        fileName: page.fileName,
        sourceUrl: page.sourceUrl,
        sizeBytes: statSync(path.join(rawDir, page.fileName)).size,
        fileSha256: fileSha256(path.join(rawDir, page.fileName))
      })),
    ...workbookDocuments.map((document) => {
      const fileName = buildWorkbookFileName(document, dateCounts);
      const filePath = path.join(rawDir, fileName);
      return {
        fileName,
        publishedAt: document.publishedAt,
        title: document.title,
        sourceUrl: document.sourceUrl,
        fileSizeBytes: document.fileSizeBytes,
        sizeBytes: statSync(filePath).size,
        fileSha256: fileSha256(filePath)
      };
    })
  ]
};

writeFileSync(path.join(manifestDir, "regional_sources.json"), `${JSON.stringify(manifest, null, 2)}\n`);

console.log(
  `Fetched ${workbookDocuments.length} North West RSMP workbook snapshots plus ` +
    `${pageDownloads.length - downloadFailures.length - pageRefusals.length} of ${pageDownloads.length} regional source pages.`
);

// A source going dark is a real failure and still reddens the run. What changed is that every
// other source was attempted first, so the log says which one went rather than only that
// something did.
if (downloadFailures.length) {
  console.error(
    `\n${downloadFailures.length} regional source page(s) could not be fetched:\n` +
      downloadFailures.map((failure) => `  ${failure.sourceUrl}`).join("\n") +
      `\n\nEither repoint the source or retire it in data/manual/regional-source-watch.csv ` +
      `and remove it from pageDownloads above. Leaving it here makes every run red, which is ` +
      `how the next real failure gets ignored.`
  );
  process.exit(1);
}

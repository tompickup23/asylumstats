// Draws the illegal working league's share images after the build, with the Estate Kit's own
// command (src/vendor/estate-kit/scripts/league.mjs, the estate-kit-league bin), which renders
// each card to a PNG at the address the page links. Run by postbuild; only when BUILD_OG=1,
// like the site's OG cards, so a quick build skips them. The rules come from the built
// league.json, so the images match the links the pages carry: the light set by default,
// the full set under LEAGUE_IMAGES=full (src/data/league-images.json).
//
// With --social it draws the full set into social/league-images/ (gitignored), outside the
// deploy, for social posts: npm run league:images:social after any build.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const social = process.argv.includes("--social");
if (!social && process.env.BUILD_OG !== "1") {
  console.log("league-images: skipped (BUILD_OG is not 1)");
  process.exit(0);
}
const dist = resolve("dist");
const input = JSON.parse(readFileSync(join(dist, "data/tables/illegal-working-penalties-by-council.league.json"), "utf8"));
if (social) input.images = JSON.parse(readFileSync(resolve("src/data/league-images.json"), "utf8")).full;
const out = social ? resolve("social/league-images") : dist;
const dir = mkdtempSync(join(tmpdir(), "iw-league-"));
try {
  for (const [name, value] of Object.entries({ data: input.data, scopes: input.scopes, images: input.images })) {
    writeFileSync(join(dir, `${name}.json`), JSON.stringify(value));
  }
  execFileSync(process.execPath, [
    resolve("src/vendor/estate-kit/scripts/league.mjs"),
    "--data", join(dir, "data.json"), "--scopes", join(dir, "scopes.json"), "--images", join(dir, "images.json"),
    "--out", out, "--png", "--no-svg"
  ], { stdio: "inherit" });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

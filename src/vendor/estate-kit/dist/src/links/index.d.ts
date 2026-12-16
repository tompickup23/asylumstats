/** The link generator: one snapshot step that reads the network, one build step that does not, the age limit and the rendered check. Importing this fetches nothing. */
export { takeSnapshot, extractIndex, sitesFor, snapshotProblems, snapshotFileName, SNAPSHOT_SCHEMA, type Snapshot, type SnapshotFile, type Fetch, type SnapshotOptions, type HubRecord, type IndexRow } from "./snapshot.js";
export { buildLinks, targetsFor, linksFor, siteName, codesFor, REASONS, LINKS_SCHEMA, type LinksFile, type Link, type Unmatched, type PagesInput, type BuildOptions } from "./build.js";
export { snapshotAgeDays, freshness, assertFresh, linksForBuild, type Freshness } from "./age.js";
export { checkRendered, checkDist, distPages, type Allowed, type CheckResult } from "./check.js";
export { linkRefusal, mayLink, linkableSites, siteForHost } from "./rules.js";
export { runCli, USAGE } from "./cli.js";
export { SITE_LINKS, LINK_RULES, LINK_HUB, JOIN_KEY, type PageKind, type PageType, type PageJoin, type SiteLinking, type Tier } from "../family/registry.js";

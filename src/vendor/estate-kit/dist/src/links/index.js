/** The link generator: one snapshot step that reads the network, one build step that does not, the age limit and the rendered check. Importing this fetches nothing. */
export { takeSnapshot, extractIndex, sitesFor, snapshotProblems, snapshotFileName, SNAPSHOT_SCHEMA } from "./snapshot.js";
export { buildLinks, targetsFor, linksFor, siteName, codesFor, REASONS, LINKS_SCHEMA } from "./build.js";
export { snapshotAgeDays, freshness, assertFresh, linksForBuild } from "./age.js";
export { checkRendered, checkDist, distPages } from "./check.js";
export { linkRefusal, mayLink, linkableSites, siteForHost } from "./rules.js";
export { runCli, USAGE } from "./cli.js";
export { SITE_LINKS, LINK_RULES, LINK_HUB, JOIN_KEY } from "../family/registry.js";

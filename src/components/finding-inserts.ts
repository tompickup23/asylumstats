/**
 * Components placed inside a finding's article at a named anchor, so the markdown carries an
 * empty `<span id="..."></span>` and no chart code. Each component lands under the heading
 * that follows its anchor and that section's opening paragraph (splitAtAnchor in
 * src/lib/finding-body-html.ts), or straight after the anchor when no heading follows.
 * Anchors must appear in the article in the order listed; a missing one stops the build.
 */
import TrueCostCategoryChart from "./TrueCostCategoryChart.astro";
import GrantRateTable from "./GrantRateTable.astro";
import HotelPopulationLatest from "./hotels/HotelPopulationLatest.astro";
import HotelPopulationTable from "./hotels/HotelPopulationTable.astro";
import IwFilm from "./illegal-working/IwFilm.astro";
import IwYearChart from "./illegal-working/IwYearChart.astro";
import IwYearTable from "./illegal-working/IwYearTable.astro";
import IwUnplaced from "./illegal-working/IwUnplaced.astro";
import IwTopCouncils from "./illegal-working/IwTopCouncils.astro";
import IwIssuedCollected from "./illegal-working/IwIssuedCollected.astro";
import IwAuditedAccounts from "./illegal-working/IwAuditedAccounts.astro";
import CvTrends from "./convictions/CvTrends.astro";
import CvFaults from "./convictions/CvFaults.astro";
import AcTypeChart from "./asylum-crime/AcTypeChart.astro";
import IwDirectorNationality from "./illegal-working/IwDirectorNationality.astro";
import FoCommunityChart from "./foreign-offenders/FoCommunityChart.astro";
import FoReturnsChart from "./foreign-offenders/FoReturnsChart.astro";
import FoSentenceTable from "./foreign-offenders/FoSentenceTable.astro";
import FoStoppedTables from "./foreign-offenders/FoStoppedTables.astro";
import FoSinceSentence from "./foreign-offenders/FoSinceSentence.astro";
import FoReleaseReasons from "./foreign-offenders/FoReleaseReasons.astro";
import AcNationalityChart from "./asylum-crime/AcNationalityChart.astro";
import HaTopCouncils from "./homelessness/HaTopCouncils.astro";

export interface FindingInsert {
  anchor: string;
  // Astro components are typed loosely across .ts files.
  component: (props: Record<string, never>) => unknown;
}

export const FINDING_INSERTS: Record<string, FindingInsert[]> = {
  "true-cost-of-asylum": [
    { anchor: "hotels-latest", component: HotelPopulationLatest },
    { anchor: "the-total", component: TrueCostCategoryChart }
  ],
  "grant-rate-league-table": [{ anchor: "grant-rate-table", component: GrantRateTable }],
  "hotel-budget-share": [{ anchor: "hotels-latest", component: HotelPopulationLatest }],
  "three-providers-monopoly": [{ anchor: "hotels-latest", component: HotelPopulationLatest }],
  "daily-hotel-cost": [{ anchor: "hotels-by-quarter", component: HotelPopulationTable }],
  "illegal-working-penalties-2008-2026": [
    { anchor: "iw-film", component: IwFilm },
    { anchor: "iw-years", component: IwYearChart },
    { anchor: "iw-year-table", component: IwYearTable },
    { anchor: "iw-unplaced", component: IwUnplaced },
    { anchor: "iw-councils", component: IwTopCouncils }
  ],
  "illegal-working-penalties-issued-and-collected": [
    { anchor: "iw-panels", component: IwIssuedCollected },
    { anchor: "iw-audited", component: IwAuditedAccounts }
  ],
  "convictions-raw-rises-and-per-head": [{ anchor: "cv-trends", component: CvTrends }],
  "convictions-release-withheld-and-wrong": [{ anchor: "cv-faults", component: CvFaults }],
  "illegal-working-penalties-by-director-nationality": [{ anchor: "iw-directors-chart", component: IwDirectorNationality }],
  "asylum-seeker-crime-by-type": [{ anchor: "ac-types", component: AcTypeChart }],
  "asylum-seeker-crime-by-nationality": [{ anchor: "ac-nationalities", component: AcNationalityChart }],
  "homeless-after-asylum-accommodation-apr-jun-2026": [{ anchor: "ha-councils", component: HaTopCouncils }],
  "foreign-offenders-living-in-the-community": [{ anchor: "fo-community", component: FoCommunityChart }],
  "foreign-offenders-figures-stopped": [
    { anchor: "fo-stopped", component: FoStoppedTables },
    { anchor: "fo-since", component: FoSinceSentence },
    { anchor: "fo-reasons", component: FoReleaseReasons }
  ],
  "foreign-offenders-returned-by-crime": [
    { anchor: "fo-offences", component: FoReturnsChart },
    { anchor: "fo-sentences", component: FoSentenceTable }
  ]
};

# Asylum Stats: status and plan, 13 December 2026 (third pass)

Local working copy (untracked). The register in the Reports repository is not changed by this file.
It replaces the second pass written earlier on 13 December. What is new: the plan is now checked against a
trial merge of the four draft pull requests and against 28 days of traffic, and both changed the order.

## 1. Status, read 13 December 2026

| Item | State | Evidence |
|---|---|---|
| `main` | 256616a, checkout level with origin, deploys green | `git status`, `gh run list` |
| Open issues | None | `gh issue list` |
| Draft PRs 205, 206, 207, 204 | Each green and mergeable against `main` on its own | `gh pr list` |
| The four merged together | Merge cleanly in the order 205, 206, 207, 204. One test of 1,004 fails (section 2) | trial merge in a throwaway worktree, `npx vitest run` |
| Dependabot 159, 146 | 159 superseded by PR 207; 146 is a downgrade and conflicts | `gh pr list` |
| UK Demographics PR 215 | Merged 13 December 2026 01:43 UTC. Off the list | `gh pr view` |
| Reports PRs 1032, 1042 | Still open, so rows R754 to R759 are not in the register on `main` | `gh pr list` |
| Reports PR 1035 | Open: traffic for the weeks of 4 November to 2 December | `gh pr list` |
| Traffic collection | Works locally today. The weekly job in Reports still lacks its token | section 3 |

## 2. Defect found by the trial merge: PR 206 carries the old note numbers

PR 205 corrects the Home Office note citations to the year ending September 2026 numbering: subsistence only is
note 24 and unaccompanied children is note 25 (`tests/reg-notes.test.ts`, lines 41 to 43, read from the notes sheet
of the workbook). PR 206 was written beside it and copies the two sentences as they stand on `main`:

- `src/lib/league-tables/fair-share.ts` line 258 cites note 29 for unaccompanied children. It should be 25.
- line 259 cites note 28 for subsistence only. It should be 24.

Each PR is green alone because the test that reads the notes sheet only exists in 205. Together, the test
"leaves no note number uncited-for" fails with six entries, all in `fair-share.ts`: notes 6, 7, 8, 22 and 23
(correct, but not yet listed in CITATIONS) and the two stale ones above. The earlier note in memory expected five
and treated it as a listing chore. Two of the six are wrong numbers that would have been published.

**Fix, on the PR 206 branch after 205 merges:** merge `main` in, change 29 to 25 and 28 to 24, add the seven
citations to CITATIONS with their subjects, rerun. Small, and it must happen before 206 merges, not after.

## 3. What the traffic says (and what it changes)

Source: Cloudflare Web Analytics, page loads from UK browsers that ran the beacon, 15 November to 12 December
2026, queried 13 December 2026. Sampled at 1 in 10, so every figure is rounded to the nearest ten.

| Section | UK page loads, 28 days | Share |
|---|---|---|
| Place pages (`/places/`) | 4,020 | 67% |
| Findings | 780 | 13% |
| Explainers | 560 | 9% |
| Homepage | 290 | 5% |
| Everything else | 390 | 6% |
| Total | 6,040 | |

- One finding, the cost piece at `/findings/true-cost-of-asylum/`, took 630 of the 780 findings loads.
- Google sent 3,260 loads (54%). Bing sent 160. UK Demographics sent 100.
- `/tables/` does not appear at all. It is not in the menu and nothing on a place page links to it.
- `/compare/` took 50, `/spending/` and `/entities/` 10 each.

Three consequences for the plan:

1. **Comparisons work has to reach the place pages to be read.** Two thirds of readers land on a council page and
   the league tables get none of them. Each place page should show that council's own row: its fair share ratio
   and its deprivation rank, with a link to the full table. This moves ahead of new tables.
2. **R183 (contingency accommodation by council on place pages) is the best next build**, because it improves the
   pages people already read. It keeps its 15 January 2027 target and goes first in January.
3. **The traffic blocker is gone for planning purposes.** The local collection runs with the wrangler sign-in if
   `CLOUDFLARE_API_TOKEN` is unset for the command. The repository secret is still worth setting so the weekly job
   runs unattended, but no decision here needs to wait on it.

## 4. Order of work

**Today, on Tom's yes (one merge train, about an hour including deploys):**

1. Merge PR 205 (notes and suppressed cells).
2. Fix PR 206 as in section 2, then merge it.
3. Merge PR 207 (dependencies). Close Dependabot 159 and 146 with a line pointing to 207.
4. Merge `main` into PR 204, rerun, then Tom's read of the two fact-check comments. Findings 1 and 3 go out
   together and the draft flag comes off. 204 stays last because it is the only one with reader prose.
5. Add `/tables/` to the menu in the same train as 206, so the fair share table is findable on day one.

**Monday 14 December:** read the 08:00 UTC refresh run, the first scheduled one with the regional source fix
(PR 197). If 205 is merged by then, it is also the first run that writes suppressed cells as null into the marts;
check the 15% movement report for any figure that moved for that reason alone.

**This week, one session each, draft PR at the end:**

6. Place page rows from the comparisons mart (fair share ratio, deprivation rank, link to table). Needs 206 merged.
7. Year change rehearsal for small boats. `/explained/how-many-small-boats-have-crossed-this-year/` took 110 UK
   loads in 28 days and reads `yearToDate.year` from the data. The first refresh of 2027 is Monday 4 January. Run the
   transform against a copy of the data with a few days of 2027 added and read the page, the homepage strip and the
   refresh movement report. A year to date of a few days against a full prior year is the case to look at.
8. Reports register pass, on Tom's yes: merge 1032, resolve `roadmap.csv` in 1042, then mark R742, R744, R745,
   R748, R751, R757 and R758 done and R756 in review in one commit. Merge 1035 (traffic) while there.

**January 2027:**

9. R183, contingency accommodation by council, counts only, no addresses. Target 15 January.
10. R750, one page per release listing every council's change, built and tested on the September edition before
    the 25 February release. The refresh job's movement report is most of the data.
11. R182 and R530. Read what is built first; the register says R182 is in progress.

**Parked, each with its gate:** the pin session (Reports PR 1010 accepted), Session C kit work (R741 and the tier
rule), the product split and provenance badges (Tom's, from the September audit).

## 5. Process changes

1. **Trial merge before any train.** Parallel sessions each pass alone and can still fail together, as section 2
   shows. Before offering a set of PRs for merge, merge them in order in a throwaway worktree, run
   `node scripts/build/sync-live.mjs` and `npx vitest run`, and report the result with the offer.
2. **Sessions that copy reader text from `main` say so in the PR.** PR 206 copied two sentences that PR 205 was
   correcting at the same hour. A brief for a parallel session should name any file another session is changing.
3. **Read traffic before ranking builds.** One query, section 3's table, at the start of each planning pass.

## 6. Ideas, ranked again with the traffic in hand

1. **The council's own row on its place page** (item 6). Highest reach for the least work.
2. **Fair share over time.** The ratio at each December since 2022, on the place page as well as the table. Two
   series, because hotels joined the local table at 31 December 2022.
3. **Refresh movement report as a public page** (most of R750).
4. **Links from the cost piece.** It is the single most read page after the place pages taken together. Check
   that it links on to the council pages and the cost explainers, and add what is missing.
5. **A general cross-page figure gate**, extending the rendered figures manifest (PR 178). The September audit's
   first priority, still open.
6. **Second holdout for the projection model.** Belongs in UK Demographics first, then synced.

## 7. Waiting on Tom, with a recommendation each

| Decision | Recommendation |
|---|---|
| Merge train of section 4, steps 1 to 3 and 5 | Yes. The one known defect is named and has a two line fix |
| PR 204 read and merge | Read the two fact-check comments, then merge findings 1 and 3 together |
| `/tables/` in the menu | Yes, in the same train as the fair share table |
| Close Dependabot 159 and 146 | Yes, once 207 is in |
| Reports PRs 1032, 1042, 1035 and the register pass | Yes, in that order |
| `CLOUDFLARE_ANALYTICS_TOKEN` secret in Reports | Set it when convenient. No longer blocks planning |
| Worktrees and merged branches | Remove the merged ones; keep `figures-e` until checked |
| Kit decisions (R741), tier rule, product split, badges, byline | Unchanged |

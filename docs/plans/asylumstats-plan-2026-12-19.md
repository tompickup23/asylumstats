# Asylum Stats: status and plan, 19 December 2026

Replaces `asylumstats-plan-2026-12-13.md`. Read at about 17:30 GMT on 19 December 2026 from `git`, `gh`, the
refresh run logs, the Reports register at `origin/main` and the Estate Kit repository. Nothing was merged,
deployed or changed in any register by this pass.

## 1. Status

| Item | State | Evidence |
|---|---|---|
| `main` | 75aae4a, level with origin; Site checks and Deploy green on every push | `gh run list` |
| Live site | Built 18 December 2026, 21:52 GMT | `Last-Modified` header on the homepage |
| Data refresh | **Failed three times running** (17 December twice, 19 December). Last good run 15 December | `gh run list --workflow "Refresh data"` |
| Open issues | 237, 238, 243, all `refresh-failed`, all the same fault | `gh issue list` |
| Parked data branches | `data/refresh-failed-2026-12-17-1748`, `-17-2022`, `-19-1624` | `git branch -r` |
| PR 242 (convictions tables that fit) | Draft, green, mergeable, layout only | `gh pr view 242` |
| PR 228 (area views of league tables) | Draft since 15 December, green then; six questions for Tom; written before the kit league tables landed, so expect conflicts | `gh pr view 228` |
| Kit | Site vendors v0.9.2. Kit is at v0.10.1. Kit PR 64 (RangeStrip) draft, build green, two fixes not yet sent | `src/vendor/README.md`, `git tag` in `~/estate-kit` |
| UK Demographics projection sync | Still pinned at the 12 October 2026 copy; the v8.1 sync (R697) is owed | `data/sync/ukd-ethnic-projections.json` |
| Draft findings | Three comparisons findings still `draft: true` (R756) | `grep` in `src/content/findings/` |
| Leftovers | One detached worktree (`kit-090-adopt-a36dfe`); nine merged `claude/*` and `pr-assets/*` branches on the remote | `git worktree list`, `git branch -r` |

## 2. The refresh fault (do this first)

Three separate causes, found in the run log of 19 December and the diff of the parked branch against `main`.

1. **The Home Office republished the regional and local authority dataset** for the year ending September 2026
   between the runs of 15 and 17 December. Same file name, new asset address, new checksum. In the notes
   sheet every group note after 12 has moved up by one: the subjects the site cites as notes 22, 23, 24 and 25
   are now 23, 24, 25 and 26. Thirteen assertions in `tests/reg-notes.test.ts` fail. The extract of the new file
   holds no note 13 at all. Whether the Home Office skipped the number or the extractor dropped a row is **not
   settled**: the file has to be opened.
2. **Council figures look unchanged.** `local-route-latest.json` differs only in its timestamp, and
   `area-comparisons.json` and `local-route-releases.json` only in the address and checksum. Not yet checked
   cell by cell against the new file.
3. **A zero week of small boats.** The series published 18 December shows no arrivals on the seven days to
   16 December. The explainer writes "no one" for zero, which is right; the test in
   `tests/explainers-search.test.ts` (line 180) looks for "0 people". The test is wrong, not the page.
4. `tests/comparison-findings.test.ts` compares the stored statistics with a recomputation by deep equality.
   Probably the changed address or checksum; to confirm when fixing.

**What readers see meanwhile:** the small boats pages stop at 10 December; every link to the regional dataset
points at the superseded asset; the note numbers printed on the tables no longer match the file a reader
would download today.

**Fix, one session, one PR:**
- Open the republished file, settle note 13, and record in the PR what changed between the two files.
- Stop typing note numbers into copy. Each citation names its subject, and the number is read from the
  extract at build time. A renumbering then moves the copy and cannot park the data.
- Make the small boats test accept the zero wording, and add zero and one cases wherever a test checks a
  generated sentence.
- Dispatch the refresh, read the movement report, close 237, 238 and 243, delete the three parked branches.

The next cron slot is Monday 21 December. The first refresh of 2027 is Monday 4 January, and the year turn
work in PR 220 only takes effect if the job is green by then.

## 3. The 13 December plan, step by step

| Step | State |
|---|---|
| 1 to 5: merge train, PR 206 note fix, `/tables/` in the menu | Done 13 December |
| 6: council's own row on place pages | Done, PR 221 |
| 7: small boats year turn rehearsal | Done, PR 220 |
| 8: Reports register pass | Done 16 December, Reports PR 1079 |
| 9: R183 contingency accommodation by council (due 15 January 2027) | Not started |
| 10: R750 one page per release (before 25 February 2027) | Not started |
| 11: R182 and R530 | Not started |

Work that was in no plan and took 14 to 19 December: the illegal working section, About and news, three kit
moves (0.7.0, 0.9.x header, footer and league tables, 0.9.2) and the convictions by nationality section, which
went live on 18 December with four findings.

## 4. Where the estate pack has drifted

- **Register.** The asylumstats rows were last brought up to date on 16 December. There is no row for the
  convictions section, the kit 0.9.x adoption or PR 242. Reports PR 1078 (estate audit of 16 December, which
  touches `roadmap.csv`, `projects.csv` and `kit_adoption.csv`) is still open, so a new pass must wait for it
  or stack on it.
- **Kit adoption.** `kit_adoption.csv` on `main` records this site as "0.6.5 vendored". It vendors 0.9.2.
  Forty-eight of its 51 rows have no decision, so R741 (open since 18 November) is still not answered.
- **The tier gate.** Section 11.2 of the 2 December plan held kit work until Tom ruled whether Asylum Stats
  joins the family footer. The site now carries the family footer from the kit. The register and
  `Decisions_Sitting_2026-11-08.md` decision 5 still say standalone. One line from Tom closes this.
- **Rows past their date and still open in the register:** R176, R184, R185, R581, R742, R981, R987, R988.
  Some are shipped and unmarked (the 16 December note lists R176 and R742); the rest need a real answer.
- **Pin session (2 December plan, 11.4).** The adult social care copy was synced on 16 December (PR 231).
  The MP directory and UK Places registry copies are still outside the sync.

## 5. Order of work

**Now**
1. Refresh fix (section 2).
2. PR 242 on Tom's yes. The live hub has its Result column off screen at desktop width.

**This week**
3. PR 228: Tom's six answers, then merge `main` in and rerun. If the answers are not coming, close it and
   keep the branch; a draft should not sit past a week.
4. Kit PR 64: the two fixes (minimum bar width, wider bar column), then a kit release, then one site PR that
   moves the vendor copy from 0.9.2 to that release and puts the range chart on the convictions hub.
5. Register pass in Reports, after or stacked on PR 1078: rows for convictions, kit adoption and PR 242;
   the kit version; the tier line; the overdue rows in section 4.
6. UK Demographics v8.1 projection sync (R697). It failed 18 guards on 16 December; it is a figures change,
   so `/fact-check` first.

**January 2027**
7. Read 28 days of traffic before ranking anything (last read 13 December; the convictions section has no
   reading yet).
8. R183 and R983, both due 15 January.
9. R750 and the release rehearsal (R984) before 25 February.
10. The three R756 findings, on Tom's read.

**Parked, each with its gate:** per nationality question pages (Tom's word); the prison and returns strand
(checked twice, Tom's word); ethnicity (a second calculation and the rule lifted); product split and
provenance badges (Tom's, from September).

## 6. Changes to how the work runs

1. **Refresh health is the first check of every session.** `gh issue list --label refresh-failed` before
   anything else. Two days of sessions on 18 and 19 December worked past three open issues.
2. **One rolling refresh issue.** The job should comment on an open `refresh-failed` issue, not open a new
   one each run.
3. **No number from a source's own numbering in copy.** Note numbers, table numbers that move, and asset
   addresses are read from the extract. This extends the existing rule against pinning a figure.
4. **A section gets its register row the day it goes live.** Convictions launched with none.
5. **A limit on open drafts.** No new section starts while a draft PR older than three days waits on Tom,
   unless Tom says so. PR 228 is four days old and each kit move has made it harder to merge.
6. **Trial merge and traffic read** from the 13 December plan both stand.

## 7. Waiting on Tom

| Decision | Recommendation |
|---|---|
| Refresh fix session | Yes, now |
| Merge PR 242 | Yes. Layout only, CI green, fixes a visible fault |
| PR 228, six questions | Answer or close this week |
| Kit PR 64: send the two fixes, then release | Yes |
| Below colour on the range chart: blue or purple | Purple from the kit, so the site does not fork a colour |
| Tier rule in the register | Record what the site already does |
| R741 kit part decisions | Take them in the register pass, with the scan redone at 0.9.2 |
| Reports PR 1078 | Merge before the next register pass |
| Per nationality pages, prison and returns strand, ethnicity | Hold until the range chart is live and read |

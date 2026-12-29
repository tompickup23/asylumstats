import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CONVICTIONS_FINDINGS } from "../src/lib/convictions-section";

/**
 * House rule: no claim or juxtaposition linking nationality, migration status or
 * asylum to crime, offending or prison. On 12 October 2026 a section of the
 * true-cost finding that set the prison population by nationality against the top
 * asylum nationalities was withdrawn, with a sentence in its criminal justice cost
 * line that did the same. This fails if prose of that kind comes back into any
 * finding, outside a dated correction notice (which records what was withdrawn).
 *
 * The pattern looks for a nationality or prison-population term and a crime term
 * in the same paragraph. It is a tripwire, not a classifier: a new hit needs a
 * human read, and an allowed paragraph is listed below with its reason.
 */
const FINDINGS = join(process.cwd(), "src/content/findings");

const CRIME = /\b(crime|crimes|criminal|offend\w*|offence\w*|prison\w*|prisoner\w*|convict\w*|arrest\w*|FNOs?)\b/i;
const NATIONALITY = /\b(nationalit\w*|foreign nationals?|Albanian|Iraqi|Iranian|Vietnamese|Eritrean|Afghan|Syrian|Sudanese|Pakistani|Jamaican|Polish|Romanian|asylum (?:seeker|nationalit)\w*)\b/i;

/** Paragraphs allowed to carry both kinds of term, with the reason. */
const ALLOWED: Array<{ file: string; contains: string; reason: string }> = [
  {
    file: "pakistan-asylum-17x-surge.md",
    contains: "Imran Khan",
    reason: "Names the arrest and sentence of a former prime minister as political context for claims, not offending by claimants."
  }
];

/**
 * The convictions by nationality section (added 18 December 2026). Tom decided on that day to
 * set this rule aside for the section, on condition that it is academically defensible: counts
 * are conviction occasions, every ratio is set against an age and sex benchmark with its range on
 * two population bases, and nationalities are never ranked. tests/convictions.test.ts holds those
 * findings to the section's copy rules instead. One part of this rule still binds them: no
 * paragraph may set asylum beside a crime or conviction term, because the data hold no
 * immigration status (scope label justice_context).
 */
const CONVICTIONS_FILES = new Set<string>(CONVICTIONS_FINDINGS.map((f) => `${f.slug}.md`));

/**
 * The asylum seeker crime section (Tom, 29 December 2026: "Allow on the site"). Its findings report this
 * site's own list of court cases. tests/asylum-crime-register.test.ts holds them to their copy rules.
 */
const isRegisterFile = (file: string) => file.startsWith("asylum-seeker-crime-");

/**
 * Findings on foreign national offenders (Tom, 29 December 2026: "Do the 2 crime suggestions"): Home Office
 * counts of people it is trying to remove, and of returns by offence. tests/foreign-offenders.test.ts holds
 * them to naming no nationality and tying no figure to asylum.
 */
const isForeignOffenderFile = (file: string) => file.startsWith("foreign-offenders-");

const paragraphs = (text: string) =>
  text
    .replace(/^---[\s\S]*?\n---\n/, "")
    .split(/\n\s*\n/)
    .filter((p) => !p.trimStart().startsWith(">"));

describe("no nationality-to-crime prose in findings", () => {
  it("finds no paragraph pairing a nationality or asylum term with a crime or prison term", () => {
    const hits: string[] = [];
    for (const file of readdirSync(FINDINGS).filter((f) => f.endsWith(".md"))) {
      for (const p of paragraphs(readFileSync(join(FINDINGS, file), "utf8"))) {
        if (!CRIME.test(p) || !NATIONALITY.test(p)) continue;
        if (CONVICTIONS_FILES.has(file) && !/\basylum\b(?! stats)/i.test(p)) continue;
        if (isRegisterFile(file) || isForeignOffenderFile(file)) continue;
        if (ALLOWED.some((a) => a.file === file && p.includes(a.contains))) continue;
        hits.push(`${file}: ${p.slice(0, 120).replace(/\s+/g, " ")}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("can fire: a planted paragraph is caught", () => {
    const planted = "Albanian nationals in the prison population correlate with the top asylum nationalities.";
    expect(CRIME.test(planted) && NATIONALITY.test(planted)).toBe(true);
  });
});

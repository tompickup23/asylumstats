import { describe, expect, it } from "vitest";
import { createCouncilMatcher, normaliseCouncilName, spellingKey } from "../scripts/lib/council-names.mjs";

const areas = [
  { code: "E07000117", name: "Burnley" },
  { code: "E06000040", name: "Windsor and Maidenhead" },
  { code: "E08000002", name: "Bury" },
  { code: "E09000001", name: "City of London" },
  { code: "E06000010", name: "Kingston upon Hull, City of" },
  { code: "E10000016", name: "Kent" },
  { code: "E06000047", name: "County Durham" },
  { code: "E08000013", name: "St. Helens" },
  { code: "S12000047", name: "Fife" },
  { code: "E09000027", name: "Richmond upon Thames" },
  { code: "E07000166", name: "Richmondshire" }
];

describe("normaliseCouncilName", () => {
  it("drops the Home Office payee marker, trailing digits and generic words", () => {
    expect(normaliseCouncilName("BURNLEY BOROUGH COUNCIL (G)")).toBe("BURNLEY");
    expect(normaliseCouncilName("KENT COUNTY COUNCIL 1 (G)")).toBe("KENT");
    expect(normaliseCouncilName("BURY METROPOLITAN BOROUGH COUNCIL1 (G)")).toBe("BURY");
  });

  it("treats & as and, and drops royal borough prefixes", () => {
    expect(normaliseCouncilName("RB OF WINDSOR & MAIDENHEAD (G)")).toBe(normaliseCouncilName("Windsor and Maidenhead"));
  });

  it("keeps City of London as London, and drops London borough prefixes", () => {
    expect(normaliseCouncilName("City of London")).toBe("LONDON");
    expect(normaliseCouncilName("LONDON BOROUGH OF HACKNEY")).toBe("HACKNEY");
  });

  it("drops postcodes in brackets and punctuation", () => {
    expect(normaliseCouncilName("NORTH YORKSHIRE CC (DL7 8AL)")).toBe("NORTH YORKSHIRE");
    expect(normaliseCouncilName("St. Helens")).toBe(normaliseCouncilName("ST HELENS COUNCIL"));
  });

  it("matches the county name either way round", () => {
    expect(normaliseCouncilName("DURHAM COUNTY COUNCIL (G)")).toBe(normaliseCouncilName("County Durham"));
  });
});

describe("createCouncilMatcher", () => {
  it("places plain spellings with the normaliser", () => {
    const { match } = createCouncilMatcher({ areas });
    expect(match("BURNLEY BOROUGH COUNCIL (G)")).toMatchObject({ areaCode: "E07000117", method: "normaliser", recipientType: "council" });
    expect(match("Kingston upon Hull City Council")).toMatchObject({ areaCode: "E06000010" });
  });

  it("does not guess between Richmond upon Thames and Richmondshire", () => {
    const { match } = createCouncilMatcher({ areas });
    expect(match("Richmond")).toMatchObject({ areaCode: null, method: "none" });
  });

  it("returns nothing for a name two codes share", () => {
    const { match, ambiguousKeys } = createCouncilMatcher({ areas: [...areas, { code: "X1", name: "Burnley District" }] });
    expect(ambiguousKeys).toHaveLength(1);
    expect(match("Burnley")).toMatchObject({ areaCode: null, method: "ambiguous" });
  });

  it("reads an alias first, case and spacing ignored", () => {
    const { match } = createCouncilMatcher({
      areas,
      aliases: [{ recipient_spelling: "HULL CITY  CNCL", area_code: "E06000010", recipient_type: "council", note: "Hull" }]
    });
    expect(match("hull city cncl")).toMatchObject({ areaCode: "E06000010", method: "alias" });
  });

  it("an alias can say a recipient is not a council, or cannot be placed", () => {
    const { match } = createCouncilMatcher({
      areas,
      aliases: [
        { recipient_spelling: "Refugee Council", area_code: "", recipient_type: "charity_or_community_group", note: "charity" },
        { recipient_spelling: "CUMBRIA COUNTY CNCL", area_code: "", recipient_type: "predecessor_council", note: "abolished" }
      ]
    });
    expect(match("Refugee Council")).toMatchObject({ areaCode: null, recipientType: "charity_or_community_group" });
    expect(match("CUMBRIA COUNTY CNCL")).toMatchObject({ areaCode: null, recipientType: "predecessor_council", note: "abolished" });
  });

  it("a scheme-specific alias applies to that scheme only", () => {
    const { match } = createCouncilMatcher({
      areas,
      aliases: [{ recipient_spelling: "Fife", scheme_code: "S1", area_code: "", recipient_type: "health_body", note: "NHS Fife" }]
    });
    expect(match("Fife", { schemeCode: "S1" })).toMatchObject({ recipientType: "health_body", areaCode: null });
    expect(match("Fife", { schemeCode: "S2" })).toMatchObject({ recipientType: "council", areaCode: "S12000047" });
    expect(match("Fife")).toMatchObject({ areaCode: "S12000047" });
  });

  it("refuses a bad alias file", () => {
    const row = { recipient_spelling: "A", area_code: "E07000117", recipient_type: "council", note: "n" };
    expect(() => createCouncilMatcher({ areas, aliases: [row, { ...row, recipient_spelling: "a" }] })).toThrow(/twice/);
    expect(() => createCouncilMatcher({ areas, aliases: [{ ...row, area_code: "E99999999" }] })).toThrow(/not a known council/);
    expect(() => createCouncilMatcher({ areas, aliases: [{ ...row, recipient_type: "charity_or_community_group" }] })).toThrow(/must not carry/);
    expect(() => createCouncilMatcher({ areas, aliases: [{ ...row, recipient_type: "pub" }] })).toThrow(/unknown recipient_type/);
  });

  it("spellingKey ignores case and runs of spaces only", () => {
    expect(spellingKey("  Citizens  UK (G) ")).toBe("CITIZENS UK (G)");
  });
});

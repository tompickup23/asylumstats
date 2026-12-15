/**
 * Who publishes this site, held in one file.
 *
 * The publisher's name may appear on the site only where his party interest travels with
 * it (tests/anonymity.test.ts, which allowlists this file and no other). So the name, the
 * declaration and the sentence that joins them live here, and the footer, the About page
 * and the Organization node all read them from here. A page that wants the name has to
 * import the sentence that declares the interest, because there is no other copy to take.
 *
 * The name goes on the About page and in the footer only. Never on a finding, an
 * explainer, a place page or an OG card: a named individual and a headline statistic do
 * not share an asset.
 */
import { SITE_NAME, SITE_URL } from "./site-identity";

export const PUBLISHER_NAME = "Tom Pickup";

/** The interest, in the words the footer has used since 10 September 2026. */
export const PUBLISHER_DECLARATION = "a Lancashire county councillor and Reform UK member";

const DECLARATION_AS_SENTENCE = PUBLISHER_DECLARATION.charAt(0).toUpperCase() + PUBLISHER_DECLARATION.slice(1);

/** The footer sentence, word for word. The About page opens "Who runs it" with it. */
export const PUBLISHER_DISCLOSURE =
  `An independent research project by ${PUBLISHER_NAME}, ${PUBLISHER_DECLARATION}; ` +
  "no party, council or candidate has any say over what appears here.";

/** Where the disclosure is set out in full: the About page section. */
export const PUBLISHER_ABOUT_PATH = "/about/#who-runs-it";

export const PUBLISHER_ID = `${SITE_URL}/about/#publisher`;

/**
 * The schema.org Person. Its description carries the declaration, so a search engine that
 * reads the name reads the interest with it.
 */
export function publisherPersonNode(): Record<string, unknown> {
  return {
    "@type": "Person",
    "@id": PUBLISHER_ID,
    name: PUBLISHER_NAME,
    url: `${SITE_URL}${PUBLISHER_ABOUT_PATH}`,
    description:
      `${DECLARATION_AS_SENTENCE}, who runs ${SITE_NAME} as an independent ` +
      "research project; no party, council or candidate has any say over what appears on the site."
  };
}

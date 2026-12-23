/**
 * The site header's data: one shape for every site, so a site supplies data and never forks the
 * markup (docs/top-of-page/STANDARD.md section 8, draft pull request 52, with the decisions of
 * 17 December 2026). Every word in it is the site's own; the kit supplies none.
 */
/** One page in a menu. `description` is one line on what the page holds, with no figure in it. */
export interface MenuLink {
    href: string;
    label: string;
    description: string;
}
/** A menu group. In the bar it is one disclosure; in the phone menu one folded heading. */
export interface MenuSection {
    /** Lower case letters, digits and hyphens: it names the group in ids. */
    id: string;
    label: string;
    /** One line on what the group holds, shown beside its pages. */
    description: string;
    /** The group's own page, where it has one: the open menu links to it. */
    href?: string;
    links: MenuLink[];
}
/**
 * What the door does with a postcode. The mode is the site's, never the part's, and no default
 * sends a postcode anywhere.
 * `local` (the default when `postcode` is left out): the site's own list is searched by name;
 *   nothing is sent.
 * `none`: nothing is sent; the door points to the site's own postcode tool.
 * `lookup`: only where a site sets every one of `endpoint`, `service`, `serviceUrl` and
 *   `approval`. The door names the service in its note before the reader presses anything, and
 *   posts the postcode to `endpoint` only on the reader's "Find it", by POST (never in an
 *   address), only to resolve a council. Sending a postcode to an outside service needs the
 *   publisher's approval for that site first (docs/SITE-HEADER.md, "Postcodes").
 */
export interface DoorPostcode {
    mode: "lookup" | "local" | "none";
    /** The service's name, said before the reader presses anything (lookup). */
    service?: string;
    /** The service's own page, linked in that note (lookup). */
    serviceUrl?: string;
    /**
     * Where the postcode is posted (lookup): https, answering in postcodes.io's bulk shape. There
     * is no default: a site that sends a postcode names where it goes.
     */
    endpoint?: string;
    /** The record of the publisher's approval to send postcodes to this service from this site (lookup): who, when, where it is written. */
    approval?: string;
    /** How a looked up council is matched to the index: its GSS code, or its name. */
    match?: "name" | "gss";
    /** The site's own postcode tool (none). */
    tool?: {
        href: string;
        label: string;
    };
}
export interface HeaderDoor {
    /** What the field takes, in the site's words: "Council, postcode or topic". */
    label: string;
    /** An example typed into the empty field. */
    placeholder?: string;
    /** Where the door goes with scripts off: the site's directory page. */
    browse: {
        href: string;
        label: string;
    };
    /** The address of the door's index (`DoorIndex` in door.ts), fetched on first open only. */
    index: string;
    /** What the door does with a postcode. Left out: `{ mode: "local" }`, which sends nothing. */
    postcode?: DoorPostcode;
}
export interface HeaderConfig {
    /**
     * `band` (default): the family look, the estate's dark band with the site's accent rule, its
     * register mark and its serif name. `plain`: the behaviour only, on the page's own paper, with
     * no register mark, no family foot line and nothing that names the publisher (UK Public
     * Contracts, decision 4).
     */
    look?: "band" | "plain";
    /** The site's key. With `band` it must be a family register key: it gives the mark. */
    site: string;
    /** The site's name as its wordmark: "Asylum Stats". */
    name: string;
    /** Printed after the lockup in print, and in the phone menu's foot line. */
    domain: string;
    /** Shown in the phone menu's foot line, never in the bar. Since 0.10.1 the foot line is printed once, at the end of the phone sheet, not in every open panel. */
    tagline?: string;
    /** `plain` only: the site's own mark, an SVG element, decorative. */
    mark?: string;
    /** The site's existing theme storage key, kept so no reader's choice is reset. */
    theme: {
        key: string;
    };
    /** Direct links in the bar (may be empty). */
    links: MenuLink[];
    sections: MenuSection[];
    /** Gathers every section behind one disclosure of this label (UK Council Tax, D8 option B). */
    more?: {
        label: string;
    };
    door: HeaderDoor;
}
/** One step of the breadcrumb the page renders at the top of its main: the last has no `href`. */
export interface Crumb {
    label: string;
    href?: string;
}

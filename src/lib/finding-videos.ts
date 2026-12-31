/**
 * Films embedded in findings, each with what a search engine and a reader without the
 * player need: the VideoObject fields and a text transcript of every figure on screen.
 *
 * The penalty map film is Asylum Stats' own, published on its YouTube channel. Its upload
 * date was read from YouTube's public watch page on 14 December 2026 (itemprop uploadDate
 * 2026-12-14T08:49:39-08:00). No length is given: the watch page reported lengthSeconds 26
 * in one place and 27 in another and, when read again on 14 December 2026, no duration, so
 * neither the button nor the VideoObject states one.
 *
 * The caption on the page is the site's own wording. The YouTube title is kept only for the
 * VideoObject, which must carry the video's real name, with the date it was read, because
 * the channel owner may retitle it. Its on-screen text was
 * read frame by frame from the published third-pass render (26.0 seconds, 780 frames) and
 * its figures from the film's figures.json (tompickup.co.uk docs/social/penalty-map-reel).
 * The film's figures are fixed: they describe the lists to the one for 1 April to 30 June
 * 2026 and do not move with the mart, so they are recorded here as the film shows them.
 */
export interface TranscriptPart {
  at: string;
  lines: string[];
}

export interface FindingVideo {
  youtubeId: string;
  /** The site's own caption, shown on the page and used as the player's accessible name. */
  caption: string;
  /** The title YouTube shows, for the VideoObject only, and the date it was read. */
  youtubeTitle: string;
  youtubeTitleRead: string;
  /** The title card's own words, quoted in the note under the film. */
  titleCard?: string;
  /** One sentence under the film on how to read it. */
  note?: string;
  description: string;
  uploadDate: string;
  poster: { src: string; width: number; height: number; alt: string };
  /** The last list period the film's figures cover, to check them against the mart. */
  periodEnd: string;
  figures: { placed: number; namedFromSep2009: number; valuePlacedGbp: number; valueShown: string };
  /** Penalties the film shows that the Home Office has since taken off its lists, so the mart no longer counts them. */
  removedSince: { count: number; valueGbp: number };
  transcript: TranscriptPart[];
}

const PENALTY_MAP: FindingVideo = {
  youtubeId: "O5T3df2C7QU",
  caption: "Film: illegal working penalties on the Home Office's named lists, placed by postcode, September 2009 to June 2026",
  youtubeTitle: "Map of companies fined for illegal working penalties in the UK over time",
  youtubeTitleRead: "2026-12-14",
  titleCard: "Employers named by the Home Office, 2009 to 2026",
  note: "each dot is one penalty, and an employer penalised more than once appears each time. The film was made before the Home Office took one penalty off its list on 23 December 2026, so its totals are one higher than this page's.",
  description:
    "Every illegal working civil penalty the Home Office named from September 2009 to June 2026, placed at the employer's published postcode, list period by list period.",
  uploadDate: "2026-12-14T08:49:39-08:00",
  poster: {
    src: "/media/illegal-working-penalty-map-poster.jpg",
    width: 720,
    height: 1280,
    alt: "Map of the UK at the end of the film: amber dots at the published postcodes of named penalties, with the counter at 13,197 penalties on the map and £305.8m value as published."
  },
  periodEnd: "2026-06-30",
  figures: { placed: 13197, namedFromSep2009: 13302, valuePlacedGbp: 305818775.6, valueShown: "£305.8m" },
  removedSince: { count: 1, valueGbp: 45000 },
  transcript: [
    {
      at: "Throughout",
      lines: ["Title: ILLEGAL WORKING PENALTIES. Employers named by the Home Office, 2009 to 2026.", "Asylum Stats, asylumstats.co.uk, top right."]
    },
    {
      at: "Opening",
      lines: [
        "Where they were, year by year.",
        "Civil penalties at the employer's postcode, in the order of the periods their lists cover, September 2009 to June 2026."
      ]
    },
    {
      at: "As the years pass",
      lines: [
        "A year label runs from 2009 to 2026, about one second a year. Dots land at each postcode as the year passes.",
        "A counter of \"penalties on the map\" climbs to 13,197, and one of \"value as published\" to £305.8m.",
        "Caption: Each dot is one penalty, at the employer's postcode.",
        "Under the year, while a gap passes: \"No lists for October 2010 to June 2011\"; \"Lists for three quarters of 2012 and 2013 not found\"; \"No list found for January to March 2016\"; \"One list covers October 2019 to December 2020\"."
      ]
    },
    {
      at: "The finished map",
      lines: ["The finished map holds: 13,197 penalties on the map, £305.8m value as published."]
    },
    {
      at: "End card",
      lines: [
        "What a dot is: One illegal working civil penalty at the employer's postcode, dated by the period of the list it appeared in. A dot is not a worker and not a criminal conviction.",
        "13,197 of the 13,302 penalties listed from September 2009 to June 2026 had a postcode that could be placed. Lists before September 2009 printed no postcodes, and some later lists are missing.",
        "Sources: Home Office, Illegal working civil penalties, lists 2008 to June 2026. ONS Postcode Directory, November 2026."
      ]
    }
  ]
};

export const FINDING_VIDEOS: Record<string, FindingVideo> = {
  "illegal-working-penalty-map": PENALTY_MAP
};

export const youtubeEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}`;
export const youtubeWatchUrl = (id: string) => `https://www.youtube.com/shorts/${id}`;

/** The VideoObject node for a finding's structured data. */
export function videoObjectNode(video: FindingVideo, pageUrl: string, siteUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: video.youtubeTitle,
    description: video.description,
    thumbnailUrl: [`${siteUrl}${video.poster.src}`],
    uploadDate: video.uploadDate,
    embedUrl: youtubeEmbedUrl(video.youtubeId),
    contentUrl: youtubeWatchUrl(video.youtubeId),
    url: pageUrl,
    transcript: video.transcript.flatMap((part) => part.lines).join(" ")
  };
}

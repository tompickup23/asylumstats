// Generated from tokens/tokens.json by scripts/build-tokens.mjs. Do not hand edit: run npm run tokens.
export const VERSION = "0.10.1";
export const tokens = {
    "color": {
        "light": {
            "bg": "#ffffff",
            "bg-subtle": "#f5f6f7",
            "bg-card": "#ffffff",
            "border": "#dbdfe3",
            "border-strong": "#c2c8ce",
            "text": "#171b1f",
            "text-muted": "#545c63",
            "text-faint": "#616970",
            "ground": "#0f1317",
            "ground-ink": "#f4f6f7",
            "ground-muted": "#98a3ac",
            "accent-ink": "#ffffff",
            "positive": "#1f6f4f",
            "warning": "#8a5a10",
            "critical": "#b42318",
            "series-1": "#166ea5",
            "series-2": "#b6550f",
            "series-3": "#6e24da",
            "series-4": "#9d1c5c",
            "series-neutral": "#6b7280",
            "series-neutral-soft": "#8b939c",
            "tooltip-bg": "#111827",
            "tooltip-fg": "#ffffff"
        },
        "dark": {
            "bg": "#0f1317",
            "bg-subtle": "#171c21",
            "bg-card": "#141a1f",
            "border": "#2a3138",
            "border-strong": "#3d464e",
            "text": "#f4f6f7",
            "text-muted": "#b6c0c8",
            "text-faint": "#98a3ac",
            "ground": "#05080a",
            "ground-ink": "#f4f6f7",
            "ground-muted": "#98a3ac",
            "accent-ink": "#0f1317",
            "positive": "#6fcf9a",
            "warning": "#f0b03e",
            "critical": "#f2857a",
            "series-1": "#5599cc",
            "series-2": "#cf7a48",
            "series-3": "#966bfe",
            "series-4": "#f83b9b",
            "series-neutral": "#9aa2ab",
            "series-neutral-soft": "#7b838c",
            "tooltip-bg": "#e6edf3",
            "tooltip-fg": "#0d1117"
        }
    },
    "band": {
        "about": "The one band per screen (decided by Tom on 17 December 2026): the site header, and a league head or landing opening joined beneath it, sit on one ground, set as --ek-band-ground, --ek-band-ink, --ek-band-muted and --ek-band-hairline, the same on every site; a skin leaves them alone. Light: the estate's dark social ground (color.light.ground). Dark: the same ground lifted one step, so the band stands off a dark page at 1.25 to 1 or better on every family and editorial skin, with ink and muted text at 4.5 to 1 or better on it. The hairline is the ink at 16% over the ground, written solid. The site shows through --ek-band-rule, its bright accent in both schemes, which each site block sets from sites (an editorial skin from its accent). tests/band.test.ts holds the contrasts.",
        "light": {
            "ground": "#0f1317",
            "ink": "#f4f6f7",
            "muted": "#98a3ac",
            "hairline": "#34373b"
        },
        "dark": {
            "ground": "#262d34",
            "ink": "#f4f6f7",
            "muted": "#98a3ac",
            "hairline": "#474d53"
        }
    },
    "sites": {
        "ukdemographics": {
            "deep": "#4338ca",
            "bright": "#7b74f2",
            "wash": "#eeeefc",
            "darkWash": "#1c1b3a",
            "name": "UK Demographics",
            "domain": "ukdemographics.co.uk"
        },
        "ukelections": {
            "deep": "#6b5334",
            "bright": "#e3d9c3",
            "wash": "#f6f2ea",
            "darkWash": "#221d14",
            "name": "UK Elections",
            "domain": "ukelections.co.uk"
        },
        "ukfoodhygiene": {
            "deep": "#1f5c4a",
            "bright": "#3fb492",
            "wash": "#edf6f3",
            "darkWash": "#0e2620",
            "name": "UK Food Hygiene Ratings",
            "domain": "ukfoodhygiene.co.uk"
        },
        "ukschoolholidaydates": {
            "deep": "#8a5a10",
            "bright": "#f0b03e",
            "wash": "#fdf3e3",
            "darkWash": "#2b1f0c",
            "name": "UK School Holiday Dates",
            "domain": "ukschoolholidaydates.co.uk"
        },
        "asylumstats": {
            "deep": "#2f5773",
            "bright": "#82abcb",
            "wash": "#eef3f7",
            "darkWash": "#122430",
            "name": "Asylum Stats",
            "domain": "asylumstats.co.uk"
        },
        "aidoge": {
            "deep": "#1c6e8a",
            "bright": "#63c3dc",
            "wash": "#e4eff4",
            "darkWash": "#123441",
            "name": "AI DOGE",
            "domain": "aidoge.co.uk"
        },
        "ukcounciltax": {
            "deep": "#0d6648",
            "bright": "#f0dfae",
            "wash": "#e9eedd",
            "darkWash": "#1a251d",
            "name": "UK Council Tax",
            "domain": "ukcounciltax.co.uk"
        },
        "councilintel": {
            "deep": "#0a5f70",
            "bright": "#3fc8dd",
            "wash": "#e8f7fa",
            "darkWash": "#2a3f45",
            "name": "Council Intel",
            "domain": "councilintel.co.uk"
        },
        "careatlas": {
            "deep": "#2f5fd6",
            "bright": "#7b9bff",
            "wash": "#e9effc",
            "darkWash": "#172240",
            "name": "Lancashire care atlas",
            "domain": "lancs-care-atlas.pages.dev"
        },
        "ukcouncils": {
            "deep": "#245b87",
            "bright": "#8cc4ed",
            "wash": "#eef5fb",
            "darkWash": "#122838",
            "name": "UK Councils",
            "domain": "ukcouncils.co.uk"
        }
    },
    "skins": {
        "about": "A skin per site, beside its accent triple: a paper triple (paper, warm paper, line) for each theme, a display scale that reaches hero size, a display face with an italic slot and the body face, a section rhythm, a radius pair and a motion set (one easing, two durations under 300 ms, both set to 0ms by a reduced motion guard), and, where a kit colour fails on the skin's paper, an override of that colour. A site entry names its register and inherits that register's skin; an editorial entry gives its own values, each quoted in $meta.sources.skins. A record entry may carry its own paper, radius and overrides where the site's own stylesheet holds them (Council Intel) or where a decision sets them (UK Council Tax's paper, D2), each quoted in $meta.sources.skins, and from 0.6.4 a ramp: a sequential map ramp derived from the site's accent, set as --ramp-1 to --ramp-7; a record entry without them reproduces the kit exactly. Keys listed in proposed were derived by scripts/derive-skin-dark.mjs, not read from the site, and wait on the owner.",
        "registers": {
            "record": {
                "about": "For the data sites: restrained, dense, colour kept for data. Every value is one the kit already ships, so a record site's output does not change.",
                "skin": {
                    "paper": {
                        "light": {
                            "paper": "#ffffff",
                            "warm": "#f5f6f7",
                            "line": "#dbdfe3"
                        },
                        "dark": {
                            "paper": "#0f1317",
                            "warm": "#171c21",
                            "line": "#2a3138"
                        }
                    },
                    "display": {
                        "1": "clamp(1.3rem, 1.16rem + 0.62vw, 1.6rem)",
                        "2": "clamp(1.65rem, 1.36rem + 1.28vw, 2.3rem)",
                        "hero": "clamp(2rem, 1.55rem + 2vw, 3rem)"
                    },
                    "face": {
                        "display": "\"Source Serif 4\", Georgia, \"Times New Roman\", serif",
                        "italic": "\"Source Serif 4\", Georgia, \"Times New Roman\", serif",
                        "italicStyle": "normal",
                        "sans": "\"Source Sans 3\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif"
                    },
                    "section": "4.5rem",
                    "radius": {
                        "radius": "10px",
                        "radius-sm": "6px"
                    },
                    "motion": {
                        "ease": "cubic-bezier(0.16, 1, 0.3, 1)",
                        "fast": "160ms",
                        "base": "200ms"
                    }
                }
            },
            "editorial": {
                "about": "For UK AI, Lancashire AI and Tour de France Lancashire: tinted paper, display type at hero scale with an italic, a wide section rhythm, more motion. The three already share this skeleton (RETHINK_2026-11.md section 3.1), so each entry gives its own values and the register adds none."
            }
        },
        "desk": {
            "about": "A desk is a dark ground band inside a light page, in both themes: its ground, ink, muted text, rule, the three state colours drawn on it and each state's ink on its badge ground. A skin that has one lists its values under desk; generated CSS sets them as --ground, --ground-ink, --ground-muted, --ground-rule, --ground-positive and so on, and a [data-ground=\"desk\"] rule points the kit's names at them, so text, rules and a chart in css mode inside the band take the desk's values. names maps each kit name to a desk key, to another kit name (kit:accent-bright), or to the kit's dark value of a name (dark:series-1): the series and neutrals on the desk are the kit's dark set, which is validated for a dark ground. There is no wash on the desk, so accent-wash is the ground. Added in 0.6.4: edge, the band's 1px border, set as --ground-edge; and a desk may hold its own value for a kit name the map reads from the dark set (series-neutral-soft on UK Council Tax's dark desk), where the kit's dark value fails on that desk: the generated CSS then sets --ground-<name> in both themes, the other theme taking the kit's dark value.",
            "names": {
                "bg": "ground",
                "bg-subtle": "ground",
                "bg-card": "ground",
                "text": "ink",
                "text-muted": "muted",
                "text-faint": "muted",
                "border": "rule",
                "border-strong": "rule",
                "positive": "positive",
                "warning": "warning",
                "critical": "critical",
                "accent": "kit:accent-bright",
                "accent-ink": "ground",
                "accent-wash": "ground",
                "series-1": "dark:series-1",
                "series-2": "dark:series-2",
                "series-3": "dark:series-3",
                "series-4": "dark:series-4",
                "series-neutral": "dark:series-neutral",
                "series-neutral-soft": "dark:series-neutral-soft"
            }
        },
        "sites": {
            "ukdemographics": {
                "register": "record"
            },
            "ukelections": {
                "register": "record"
            },
            "ukfoodhygiene": {
                "register": "record"
            },
            "ukschoolholidaydates": {
                "register": "record"
            },
            "asylumstats": {
                "register": "record"
            },
            "aidoge": {
                "register": "record"
            },
            "ukcounciltax": {
                "register": "record",
                "paper": {
                    "light": {
                        "paper": "#f6f1e4",
                        "warm": "#ece6d6",
                        "line": "#dcd5c2"
                    },
                    "dark": {
                        "paper": "#0c1310",
                        "warm": "#131b16",
                        "line": "#2a372e"
                    }
                },
                "display": {
                    "1": "clamp(1.3rem, 1.16rem + 0.62vw, 1.6rem)",
                    "2": "clamp(1.65rem, 1.36rem + 1.28vw, 2.3rem)",
                    "hero": "clamp(2.5rem, 1.6rem + 4vw, 4.5rem)"
                },
                "overrides": {
                    "light": {
                        "bg-card": "#fffdf8",
                        "border-strong": "#b7ae96",
                        "text": "#1b1f1a",
                        "text-muted": "#55594d",
                        "text-faint": "#626656",
                        "series-1": "#0d6648",
                        "series-2": "#8e8360",
                        "series-3": "#181100",
                        "series-4": "#392f0e",
                        "series-neutral-soft": "#7d858d"
                    },
                    "dark": {
                        "bg-card": "#151f19",
                        "border-strong": "#435245",
                        "text": "#f4efe2",
                        "text-muted": "#c1bfae",
                        "text-faint": "#9d9d8c",
                        "accent-ink": "#0c1310",
                        "series-1": "#2ea471",
                        "series-2": "#f7e4aa",
                        "series-3": "#736847",
                        "series-4": "#c9bd99"
                    }
                },
                "desk": {
                    "light": {
                        "ground": "#0e4a36",
                        "ink": "#f7f2e3",
                        "muted": "#bdc8b8",
                        "rule": "#336552",
                        "edge": "#52775a",
                        "positive": "#6fcf9a",
                        "warning": "#f0b03e",
                        "critical": "#f39287",
                        "positive-ink": "#c1e4c6",
                        "positive-bg": "#256a4e",
                        "warning-ink": "#f4d8a1",
                        "warning-bg": "#446238",
                        "critical-ink": "#f5c6b9",
                        "critical-bg": "#455846",
                        "series-1": "#57c792",
                        "series-2": "#f0dda4",
                        "series-3": "#978c69",
                        "series-4": "#fffcf2",
                        "series-neutral-soft": "#858c93"
                    },
                    "dark": {
                        "ground": "#0e4a36",
                        "ink": "#f7f2e3",
                        "muted": "#bdc8b8",
                        "rule": "#336552",
                        "edge": "#52775a",
                        "positive": "#6fcf9a",
                        "warning": "#f0b03e",
                        "critical": "#f39287",
                        "positive-ink": "#c1e4c6",
                        "positive-bg": "#256a4e",
                        "warning-ink": "#f4d8a1",
                        "warning-bg": "#446238",
                        "critical-ink": "#f5c6b9",
                        "critical-bg": "#455846",
                        "series-1": "#57c792",
                        "series-2": "#f0dda4",
                        "series-3": "#978c69",
                        "series-4": "#fffcf2",
                        "series-neutral-soft": "#858c93"
                    }
                },
                "ramp": {
                    "sequential": [
                        "#0a2e20",
                        "#013d29",
                        "#014d35",
                        "#036043",
                        "#017653",
                        "#029066",
                        "#05b27e"
                    ]
                },
                "proposed": [
                    "overrides.light.series-neutral-soft",
                    "desk.light.positive-ink",
                    "desk.light.positive-bg",
                    "desk.light.warning-ink",
                    "desk.light.warning-bg",
                    "desk.light.critical-ink",
                    "desk.light.critical-bg",
                    "desk.light.series-neutral-soft",
                    "desk.dark.positive-ink",
                    "desk.dark.positive-bg",
                    "desk.dark.warning-ink",
                    "desk.dark.warning-bg",
                    "desk.dark.critical-ink",
                    "desk.dark.critical-bg",
                    "desk.dark.series-neutral-soft",
                    "desk.light.muted",
                    "desk.light.rule",
                    "desk.light.edge",
                    "desk.dark.muted",
                    "desk.dark.rule",
                    "desk.dark.edge",
                    "ramp.sequential",
                    "overrides.light.series-2",
                    "overrides.light.series-3",
                    "overrides.light.series-4",
                    "overrides.dark.series-1",
                    "overrides.dark.series-2",
                    "overrides.dark.series-3",
                    "overrides.dark.series-4",
                    "desk.light.critical",
                    "desk.light.series-1",
                    "desk.light.series-2",
                    "desk.light.series-3",
                    "desk.light.series-4",
                    "desk.dark.critical",
                    "desk.dark.series-1",
                    "desk.dark.series-2",
                    "desk.dark.series-3",
                    "desk.dark.series-4"
                ]
            },
            "councilintel": {
                "register": "record",
                "paper": {
                    "light": {
                        "paper": "#fafaf8",
                        "warm": "#f1f2ef",
                        "line": "#d9dde0"
                    },
                    "dark": {
                        "paper": "#263035",
                        "warm": "#2e393f",
                        "line": "#404c53"
                    }
                },
                "radius": {
                    "radius": "4px",
                    "radius-sm": "3px"
                },
                "overrides": {
                    "light": {
                        "bg-card": "#fafaf8",
                        "text": "#15191c",
                        "text-muted": "#5c6670",
                        "border-strong": "#b9c0c6",
                        "series-neutral-soft": "#818891"
                    },
                    "dark": {
                        "bg-card": "#263035",
                        "text": "#eef1f2",
                        "text-muted": "#a9b2b9",
                        "text-faint": "#a2adb6",
                        "border-strong": "#525f68",
                        "accent": "#5fd0e2",
                        "critical": "#f79d94"
                    }
                },
                "proposed": [
                    "overrides.light.series-neutral-soft"
                ],
                "desk": {
                    "light": {
                        "ground": "#0d2b33",
                        "ink": "#eef4f5",
                        "muted": "#9fb6bc",
                        "rule": "#1f4650",
                        "positive": "#43b386",
                        "warning": "#e2a93b",
                        "critical": "#ef6a5f",
                        "positive-ink": "#b7ead3",
                        "positive-bg": "#1b4a3a",
                        "warning-ink": "#ffe4a8",
                        "warning-bg": "#4f3a0e",
                        "critical-ink": "#ffc9c3",
                        "critical-bg": "#5a1f19"
                    },
                    "dark": {
                        "ground": "#08191e",
                        "ink": "#eef4f5",
                        "muted": "#93a8ae",
                        "rule": "#1b3a42",
                        "positive": "#43b386",
                        "warning": "#e2a93b",
                        "critical": "#ef6a5f",
                        "positive-ink": "#b7ead3",
                        "positive-bg": "#1b4a3a",
                        "warning-ink": "#ffe4a8",
                        "warning-bg": "#4f3a0e",
                        "critical-ink": "#ffc9c3",
                        "critical-bg": "#5a1f19"
                    }
                }
            },
            "careatlas": {
                "register": "record"
            },
            "ukcouncils": {
                "register": "record",
                "paper": {
                    "light": {
                        "paper": "#f7f8f6",
                        "warm": "#eef0ee",
                        "line": "#d8dde0"
                    },
                    "dark": {
                        "paper": "#0f1317",
                        "warm": "#171c21",
                        "line": "#2a3138"
                    }
                },
                "display": {
                    "1": "clamp(1.3rem, 1.16rem + 0.62vw, 1.6rem)",
                    "2": "clamp(1.65rem, 1.36rem + 1.28vw, 2.3rem)",
                    "hero": "clamp(2.5rem, 1.6rem + 4vw, 4.5rem)"
                },
                "overrides": {
                    "light": {
                        "series-neutral-soft": "#838b93"
                    }
                },
                "desk": {
                    "light": {
                        "ground": "#142634",
                        "ink": "#f4f6f7",
                        "muted": "#bcc2c6",
                        "rule": "#384753",
                        "edge": "#38556c",
                        "positive": "#6fcf9a",
                        "warning": "#f0b03e",
                        "critical": "#f2857a",
                        "positive-ink": "#bfe6d2",
                        "positive-bg": "#2a4f4c",
                        "warning-ink": "#f2daad",
                        "warning-bg": "#494736",
                        "critical-ink": "#f3c9c5",
                        "critical-bg": "#493d45"
                    },
                    "dark": {
                        "ground": "#283945",
                        "ink": "#f4f6f7",
                        "muted": "#c1c7cb",
                        "rule": "#495761",
                        "edge": "#48657b",
                        "positive": "#6fcf9a",
                        "warning": "#f0b03e",
                        "critical": "#f2857a",
                        "positive-ink": "#bfe6d2",
                        "positive-bg": "#395d59",
                        "warning-ink": "#f2daad",
                        "warning-bg": "#585643",
                        "critical-ink": "#f3c9c5",
                        "critical-bg": "#584b52"
                    }
                },
                "ramp": {
                    "sequential": [
                        "#10293e",
                        "#003559",
                        "#014470",
                        "#025489",
                        "#0168a8",
                        "#027fcb",
                        "#269df3"
                    ]
                },
                "proposed": [
                    "paper.light",
                    "overrides.light.series-neutral-soft",
                    "desk.light",
                    "desk.dark",
                    "ramp.sequential"
                ]
            },
            "ukai": {
                "register": "editorial",
                "name": "UK Artificial Intelligence",
                "domain": "ukartificialintelligence.co.uk",
                "accent": {
                    "deep": "#255848",
                    "bright": "#87ae91",
                    "wash": "#e4e9dc",
                    "darkWash": "#1e2928"
                },
                "paper": {
                    "light": {
                        "paper": "#f8f6ef",
                        "warm": "#eeece2",
                        "line": "#d5d9cc"
                    },
                    "dark": {
                        "paper": "#10171a",
                        "warm": "#182124",
                        "line": "#29363a"
                    }
                },
                "display": {
                    "1": "27px",
                    "2": "clamp(36px, 4.4vw, 57px)",
                    "hero": "clamp(70px, 7.6vw, 106px)"
                },
                "face": {
                    "display": "\"Newsreader\", Georgia, \"Times New Roman\", serif",
                    "italic": "\"Newsreader\", Georgia, \"Times New Roman\", serif",
                    "italicStyle": "italic",
                    "sans": "\"Manrope\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", Helvetica, Arial, sans-serif"
                },
                "section": "96px",
                "radius": {
                    "radius": "12px",
                    "radius-sm": "3px"
                },
                "motion": {
                    "ease": "cubic-bezier(0.2, 0.8, 0.2, 1)",
                    "fast": "180ms",
                    "base": "250ms"
                },
                "overrides": {
                    "light": {
                        "series-neutral-soft": "#818891"
                    }
                },
                "proposed": [
                    "paper.dark",
                    "accent.darkWash",
                    "overrides.light.series-neutral-soft"
                ]
            },
            "lancashireai": {
                "register": "editorial",
                "name": "Lancashire AI",
                "domain": "lancashireai.co.uk",
                "accent": {
                    "deep": "#9d2235",
                    "bright": "#c17480",
                    "wash": "#f3e5e1",
                    "darkWash": "#2c2025"
                },
                "paper": {
                    "light": {
                        "paper": "#faf6f0",
                        "warm": "#f2ebe0",
                        "line": "#e5dcd0"
                    },
                    "dark": {
                        "paper": "#181419",
                        "warm": "#221c23",
                        "line": "#382f38"
                    }
                },
                "display": {
                    "1": "22px",
                    "2": "clamp(30px, 4.4vw, 46px)",
                    "hero": "clamp(44px, 5.6vw, 80px)"
                },
                "face": {
                    "display": "\"Fraunces\", Georgia, \"Times New Roman\", serif",
                    "italic": "\"Fraunces\", Georgia, \"Times New Roman\", serif",
                    "italicStyle": "italic",
                    "sans": "\"Inter\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", Helvetica, Arial, sans-serif"
                },
                "section": "108px",
                "radius": {
                    "radius": "16px",
                    "radius-sm": "10px"
                },
                "motion": {
                    "ease": "cubic-bezier(0.2, 0.8, 0.2, 1)",
                    "fast": "180ms",
                    "base": "250ms"
                },
                "overrides": {
                    "light": {
                        "series-neutral-soft": "#818891"
                    }
                },
                "proposed": [
                    "paper.dark",
                    "accent.bright",
                    "accent.darkWash",
                    "overrides.light.series-neutral-soft"
                ]
            },
            "tourdefrancelancashire": {
                "register": "editorial",
                "name": "Tour de France Lancashire",
                "domain": "tourdefrancelancashire.co.uk",
                "accent": {
                    "deep": "#c8102e",
                    "bright": "#db6175",
                    "wash": "#f7e4dd",
                    "darkWash": "#311c23"
                },
                "paper": {
                    "light": {
                        "paper": "#fbf6ec",
                        "warm": "#f4eedf",
                        "line": "#e2d8c3"
                    },
                    "dark": {
                        "paper": "#1a1318",
                        "warm": "#251b22",
                        "line": "#3d2d37"
                    }
                },
                "display": {
                    "1": "clamp(1.25rem, 2vw, 1.6rem)",
                    "2": "clamp(1.8rem, 3.6vw, 2.9rem)",
                    "hero": "clamp(2.7rem, 6.6vw, 5.4rem)"
                },
                "face": {
                    "display": "\"Fraunces\", Georgia, \"Times New Roman\", serif",
                    "italic": "\"Fraunces\", Georgia, \"Times New Roman\", serif",
                    "italicStyle": "italic",
                    "sans": "\"Hanken Grotesk\", system-ui, -apple-system, \"Segoe UI\", sans-serif"
                },
                "section": "clamp(3.2rem, 7vw, 6rem)",
                "radius": {
                    "radius": "18px",
                    "radius-sm": "12px"
                },
                "motion": {
                    "ease": "cubic-bezier(0.2, 0.7, 0.2, 1)",
                    "fast": "180ms",
                    "base": "250ms"
                },
                "overrides": {
                    "light": {
                        "series-neutral-soft": "#828992"
                    }
                },
                "proposed": [
                    "paper.dark",
                    "accent.bright",
                    "accent.wash",
                    "accent.darkWash",
                    "overrides.light.series-neutral-soft"
                ]
            }
        }
    },
    "aliases": {
        "about": "Each site's legacy custom property names, mapped to kit names, written by the token build as generated/aliases/<site>.css: a block a site splices below the kit's estate-tokens block (and below its skin block), so the next splice of the kit leaves it alone. One list per name set; a site names the set it uses. Nothing new may use these names; they go as each template is rewritten. Decision D in RETHINK_2026-11.md.",
        "sets": {
            "pre-system-2026-08": {
                "about": "The 28 names the pre system stylesheet used, mapped when UK Demographics moved to the estate block on 29 August 2026 and copied by UK Council Tax. --tooltip-bg and --tooltip-fg are not here: the kit block sets both themes of each, and a copy below it would undo the dark values.",
                "names": {
                    "bg-soft": "var(--bg-subtle)",
                    "bg-deep": "var(--bg-subtle)",
                    "surface": "var(--bg-card)",
                    "surface-muted": "var(--bg-subtle)",
                    "ink": "var(--text)",
                    "ink-soft": "var(--text-muted)",
                    "muted": "var(--text-muted)",
                    "panel": "var(--bg-card)",
                    "panel-strong": "var(--bg-subtle)",
                    "panel-soft": "var(--bg-subtle)",
                    "accent-2": "var(--positive)",
                    "accent-3": "var(--accent)",
                    "accent-teal": "var(--accent-bright)",
                    "accent-teal-deep": "var(--accent)",
                    "accent-glow": "color-mix(in srgb, var(--accent) 18%, transparent)",
                    "coral": "var(--critical)",
                    "focus-ring": "var(--accent)",
                    "status-warn-bg": "color-mix(in srgb, var(--warning) 8%, transparent)",
                    "status-warn-border": "color-mix(in srgb, var(--warning) 45%, transparent)",
                    "status-warn-text": "var(--warning)",
                    "status-warn-tint": "color-mix(in srgb, var(--warning) 14%, transparent)",
                    "status-warn-dark": "var(--warning)",
                    "status-good-text": "var(--positive)",
                    "status-bad-text": "var(--critical)",
                    "body-bg-image": "var(--bg)",
                    "grid-line": "transparent",
                    "grid-vignette": "transparent",
                    "header-backdrop": "var(--bg)"
                }
            }
        },
        "sites": {
            "ukdemographics": {
                "set": "pre-system-2026-08",
                "source": "ukdemographics src/styles/global.css at origin/main 9f7192f, read 11 November 2026: lines 75 to 98 (the Compatibility aliases, --bg-soft to --status-bad-text) and lines 105 to 108 (the retired gradient names), inside its estate-tokens block; lines 99 and 100 (--tooltip-bg, --tooltip-fg) are dropped. Its three @fontsource imports, lines 17 to 19, move above the kit block."
            },
            "ukcounciltax": {
                "set": "pre-system-2026-08",
                "source": "ukcounciltax src/styles/global.css at origin/main ede1678, read 11 November 2026: lines 143 to 166 and 171 to 174, in the site's own :root rule below estate-tokens:end, which it already took from the kit (HANDOVER_2026-11.md section How a site adopts the kit)."
            }
        }
    },
    "font": {
        "display": {
            "family": "Source Serif 4",
            "stack": "\"Source Serif 4\", Georgia, \"Times New Roman\", serif",
            "weights": [
                600
            ],
            "files": {
                "600": "fonts/SourceSerif4-SemiBold.ttf"
            }
        },
        "sans": {
            "family": "Source Sans 3",
            "stack": "\"Source Sans 3\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif",
            "weights": [
                400,
                600
            ],
            "files": {
                "400": "fonts/SourceSans3-Regular.ttf",
                "600": "fonts/SourceSans3-SemiBold.ttf"
            }
        }
    },
    "text": {
        "xs": "0.78rem",
        "sm": "0.875rem",
        "base": "1.0625rem",
        "md": "1.1875rem",
        "lg": "clamp(1.3rem, 1.16rem + 0.62vw, 1.6rem)",
        "xl": "clamp(1.65rem, 1.36rem + 1.28vw, 2.3rem)",
        "2xl": "clamp(2rem, 1.55rem + 2vw, 3rem)"
    },
    "space": {
        "2xs": "0.25rem",
        "xs": "0.5rem",
        "sm": "0.75rem",
        "md": "1rem",
        "lg": "1.5rem",
        "xl": "2rem",
        "2xl": "3rem",
        "3xl": "4.5rem"
    },
    "radius": {
        "radius": "10px",
        "radius-sm": "6px"
    },
    "shadow": {
        "light": {
            "shadow-soft": "0 1px 2px rgba(23, 27, 31, 0.05)",
            "shadow": "0 1px 2px rgba(23, 27, 31, 0.06), 0 8px 24px rgba(23, 27, 31, 0.06)"
        },
        "dark": {
            "shadow-soft": "0 1px 2px rgba(0, 0, 0, 0.4)",
            "shadow": "0 1px 2px rgba(0, 0, 0, 0.4), 0 8px 24px rgba(0, 0, 0, 0.32)"
        }
    },
    "ramp": {
        "about": "Map ramps, drawn on the estate ground in every theme, as the UK Demographics maps are. Ported unchanged from ukdemographics src/lib/map/indicators.ts (SEQUENTIAL, DIVERGING) and src/lib/map/render.ts (na, naStripe, context), origin/main, 4 November 2026. Fixed classes: a colour always means the same value.",
        "ground": "#0f1317",
        "sequential": [
            "#25233e",
            "#2e2b5c",
            "#39357b",
            "#46419c",
            "#5751be",
            "#6d66de",
            "#8c86f5"
        ],
        "diverging": [
            "#b0703a",
            "#7a5636",
            "#6e747a",
            "#3b3878",
            "#524dad",
            "#7b74f2",
            "#b9b5f9"
        ],
        "na": "#2a3038",
        "naStripe": "#4b535c",
        "context": "#1b2229",
        "ink": "#f4f6f7",
        "muted": "#98a3ac"
    },
    "map": {
        "about": "Map ramps on the page surface (0.10.0; Tom's decision 2 of 17 December 2026, docs/maps/STANDARD.md section 6): maps sit on the page in light mode, not on the estate ground. Each site's ramp is built in OKLCH on the hue of its accent deep (scripts/map-ramp.mjs), seven steps, chroma 0.03 + 0.085 sin(pi(0.15 + 0.7t)); light lightness runs from 0.76 to 0.31 (more is darker on paper), dark from 0.42 to 0.91 (more is brighter on the dark page). Missing data is one quiet fill per scheme with a counted key chip, never a stripe (section 5, rule 7). Written as --map-1 to --map-7 and --map-na in every token and skin block, so one SVG follows the page; a share image keeps the estate ground and the ramp above. tests/map-ramps.test.ts validates every ramp in both schemes.",
        "steps": 7,
        "light": {
            "from": 0.76,
            "to": 0.31,
            "na": "#e9ecef"
        },
        "dark": {
            "from": 0.42,
            "to": 0.91,
            "na": "#262d34"
        }
    },
    "party": {
        "default": "#475467",
        "colours": {
            "Labour": "#c1121f",
            "Conservative": "#1d4e89",
            "Reform UK": "#12b5cb",
            "Liberal Democrats": "#f59e0b",
            "Green Party": "#138a52",
            "SNP": "#fdf24e",
            "Plaid Cymru": "#3f9c35",
            "Independent": "#888888",
            "Workers Party of Britain": "#a78bfa",
            "SDP": "#8c1f3a",
            "Restore Britain": "#0f2545",
            "DUP": "#d46a4c",
            "Sinn Féin": "#326760",
            "SDLP": "#2aa82c",
            "Alliance": "#f6cb2f",
            "UUP": "#48a5ee",
            "Traditional Unionist Voice \u002d TUV": "#0c3a6a",
            "Speaker seeking re-election": "#708090",
            "Our West Lancashire": "#5DADE2",
            "UKIP": "#70147A",
            "BNP": "#2D2D86",
            "No Overall Control": "#888888"
        },
        "aliases": {
            "Workers Party": "Workers Party of Britain",
            "Green": "Green Party",
            "Liberal Democrat": "Liberal Democrats",
            "Lib Dem": "Liberal Democrats",
            "Labour & Co-operative Party": "Labour",
            "Labour & Co-operative": "Labour",
            "Labour and Co-operative": "Labour",
            "Labour (Co-op)": "Labour",
            "Lab & Co-op": "Labour",
            "Our West Lancs": "Our West Lancashire",
            "Speaker": "Speaker seeking re-election",
            "TUV": "Traditional Unionist Voice \u002d TUV"
        },
        "display": {
            "Traditional Unionist Voice \u002d TUV": "Traditional Unionist Voice (TUV)"
        },
        "notes": [
            "Every value is the one ukelections uses in src/lib/predictions.ts partyColour(), read from origin/main on 4 November 2026, except four that ukelections does not carry: Our West Lancashire, UKIP, BNP and No Overall Control, which keep the clawd src/utils/constants.js value.",
            "The Traditional Unionist Voice key is the party name exactly as ukelections stores it, so a lookup matches the data; its hyphen is written as a JSON escape so the verbatim name passes the dash check. It is for lookup only: display gives the name a label prints, Traditional Unionist Voice (TUV), and TUV is an alias.",
            "Other (#999999 in clawd) is dropped: a residual bucket takes series-neutral, never a party colour."
        ],
        "changes": [
            {
                "copy": "ukdemographics src/components/MpCard.astro",
                "party": "Conservative",
                "from": "#0087dc",
                "to": "#1d4e89"
            },
            {
                "copy": "ukdemographics src/components/MpCard.astro",
                "party": "Labour",
                "from": "#dc241f",
                "to": "#c1121f"
            },
            {
                "copy": "ukdemographics src/components/MpCard.astro",
                "party": "Liberal Democrats",
                "from": "#faa61a",
                "to": "#f59e0b"
            },
            {
                "copy": "ukdemographics src/components/MpCard.astro",
                "party": "Reform UK",
                "from": "#12b6cf",
                "to": "#12b5cb"
            },
            {
                "copy": "ukdemographics src/components/MpCard.astro",
                "party": "Green (key renamed Green Party, Green kept as an alias)",
                "from": "#6ab023",
                "to": "#138a52"
            },
            {
                "copy": "ukdemographics src/components/MpCard.astro",
                "party": "SNP",
                "from": "#ffff00",
                "to": "#fdf24e"
            },
            {
                "copy": "ukdemographics src/components/MpCard.astro",
                "party": "Plaid Cymru",
                "from": "#008142",
                "to": "#3f9c35"
            },
            {
                "copy": "ukdemographics src/components/MpCard.astro",
                "party": "Independent",
                "from": "#800080",
                "to": "#888888"
            },
            {
                "copy": "ukdemographics src/components/MpCard.astro",
                "party": "(unknown party default)",
                "from": "#8e8e93",
                "to": "#475467"
            },
            {
                "copy": "asylumstats src/components/MpCard.astro",
                "party": "the same nine changes as ukdemographics MpCard.astro, whose map it copies exactly",
                "from": "as above",
                "to": "as above"
            },
            {
                "copy": "clawd src/utils/constants.js PARTY_COLORS",
                "party": "Labour and its five Co-operative aliases",
                "from": "#DC241F",
                "to": "#c1121f"
            },
            {
                "copy": "clawd src/utils/constants.js PARTY_COLORS",
                "party": "Conservative",
                "from": "#0087DC",
                "to": "#1d4e89"
            },
            {
                "copy": "clawd src/utils/constants.js PARTY_COLORS",
                "party": "Liberal Democrats and Lib Dem",
                "from": "#FAA61A",
                "to": "#f59e0b"
            },
            {
                "copy": "clawd src/utils/constants.js PARTY_COLORS",
                "party": "Reform UK",
                "from": "#12B6CF",
                "to": "#12b5cb"
            },
            {
                "copy": "clawd src/utils/constants.js PARTY_COLORS",
                "party": "Green and Green Party",
                "from": "#6AB023",
                "to": "#138a52"
            },
            {
                "copy": "clawd src/utils/constants.js PARTY_COLORS",
                "party": "Workers Party",
                "from": "#b71c1c",
                "to": "#a78bfa"
            },
            {
                "copy": "clawd src/utils/constants.js PARTY_COLORS",
                "party": "Speaker",
                "from": "#333333",
                "to": "#708090"
            },
            {
                "copy": "clawd src/utils/constants.js PARTY_COLORS",
                "party": "Other",
                "from": "#999999",
                "to": "dropped; use series-neutral"
            },
            {
                "copy": "clawd src/utils/constants.js getPartyColor() fallback",
                "party": "(unknown party default)",
                "from": "#888",
                "to": "#475467"
            },
            {
                "copy": "clawd src/pages/TVDashboard.jsx",
                "party": "Labour",
                "from": "#E4003B",
                "to": "#c1121f"
            },
            {
                "copy": "clawd src/pages/TVDashboard.jsx",
                "party": "Conservative",
                "from": "#0087DC",
                "to": "#1d4e89"
            },
            {
                "copy": "clawd src/pages/TVDashboard.jsx",
                "party": "Reform UK",
                "from": "#12B6CF",
                "to": "#12b5cb"
            },
            {
                "copy": "clawd src/pages/TVDashboard.jsx",
                "party": "Liberal Democrat and Liberal Democrats",
                "from": "#FAA61A",
                "to": "#f59e0b"
            },
            {
                "copy": "clawd src/pages/TVDashboard.jsx",
                "party": "Green",
                "from": "#6AB023",
                "to": "#138a52"
            },
            {
                "copy": "clawd src/pages/TVDashboard.jsx",
                "party": "Independent",
                "from": "#888",
                "to": "#888888"
            }
        ]
    },
    "compact": {
        "about": "A compact block for a site with no build step and a byte budget, written by the token build as generated/compact/<site>.css (0.7.0). It holds the values of the site's token block and skin block resolved to plain values: one :root rule for light, one prefers-color-scheme rule holding only the names whose dark value differs, and the [data-ground=\"desk\"] rule where the skin has a desk. Only the names the site lists are written, and every listed name must be one its skin palette, its desk or the kit's non colour tokens set, or the build stops. There are no data-theme selectors: a compact site follows the system scheme and has no theme switch. The values are the skin palette's, so the gates that hold the skin hold this block too.",
        "sites": {
            "councilintel": {
                "about": "The names Council Intel's viewer reads once its own names are moved onto the kit's (clawd apps/councilintel/web/app/app.css at origin/main 010933ece, read 20 November 2026). Its three state washes and its cohort map fills are not kit tokens and stay in the viewer's own stylesheet below the block.",
                "names": [
                    "bg",
                    "bg-subtle",
                    "bg-card",
                    "border",
                    "border-strong",
                    "text",
                    "text-muted",
                    "text-faint",
                    "accent",
                    "accent-bright",
                    "accent-wash",
                    "positive",
                    "warning",
                    "critical",
                    "ground",
                    "ground-ink",
                    "ground-muted",
                    "ground-rule",
                    "ground-positive",
                    "ground-warning",
                    "ground-critical",
                    "ground-positive-ink",
                    "ground-positive-bg",
                    "ground-warning-ink",
                    "ground-warning-bg",
                    "ground-critical-ink",
                    "ground-critical-bg",
                    "radius",
                    "radius-sm",
                    "shadow",
                    "font-display",
                    "font-sans"
                ],
                "desk": [
                    "bg",
                    "bg-subtle",
                    "bg-card",
                    "text",
                    "text-muted",
                    "text-faint",
                    "border",
                    "border-strong",
                    "positive",
                    "warning",
                    "critical",
                    "accent"
                ]
            }
        }
    },
    "print": {
        "about": "Print sheets: the page box, faces, type sizes in points, leading and colours of a printed surface. A sheet is not a site and has no dark theme. It is generated as generated/print/<sheet>.css (an @page rule and a block of --print-* custom properties between estate-print markers) and read in Python with print_tokens(). The values are the surface's own, quoted in $meta.sources.print, so taking the sheet changes nothing on the page.",
        "sheets": {
            "brief": {
                "about": "The house brief that Reports tools/md2pdf.py prints: A4, a serif body under sans headings, navy headings and table heads, one red accent.",
                "page": {
                    "size": "A4",
                    "margin": "16mm 15mm 18mm 15mm"
                },
                "face": {
                    "body": "Georgia, 'Times New Roman', serif",
                    "heading": "'Helvetica Neue', Helvetica, Arial, sans-serif",
                    "footer": "Helvetica, Arial, sans-serif",
                    "mono": "Menlo, monospace"
                },
                "size": {
                    "root": "10.4pt",
                    "h1": "21pt",
                    "h2": "13.5pt",
                    "h3": "11.2pt",
                    "lede": "9.6pt",
                    "table": "9.1pt",
                    "small": "8.8pt",
                    "footer": "8pt",
                    "front-heading": "12.5pt",
                    "pocket": "11pt",
                    "pocket-heading": "15pt"
                },
                "leading": "1.4",
                "color": {
                    "paper": "#fff",
                    "text": "#1a1a1a",
                    "strong": "#111",
                    "lede": "#333",
                    "muted": "#6b7280",
                    "heading": "#16233b",
                    "on-heading": "#fff",
                    "accent": "#b8312f",
                    "rule": "#c9ced6",
                    "panel": "#f3f5f9",
                    "stripe": "#f7f8fa",
                    "quote-bg": "#eef6ee",
                    "quote-rule": "#2f7d4f",
                    "flag-bg": "#fff1cc",
                    "flag-border": "#e0b64a",
                    "flag-ink": "#5a3d00",
                    "ask-bg": "#f9ecec",
                    "ask-stripe": "#f5e3e3",
                    "ask-ink": "#4a1f1f",
                    "answer-bg": "#eef6ee",
                    "answer-stripe": "#e4f0e4"
                },
                "text-on": [
                    [
                        "text",
                        "paper"
                    ],
                    [
                        "strong",
                        "paper"
                    ],
                    [
                        "lede",
                        "paper"
                    ],
                    [
                        "muted",
                        "paper"
                    ],
                    [
                        "heading",
                        "paper"
                    ],
                    [
                        "accent",
                        "paper"
                    ],
                    [
                        "on-heading",
                        "heading"
                    ],
                    [
                        "accent",
                        "panel"
                    ],
                    [
                        "text",
                        "panel"
                    ],
                    [
                        "text",
                        "stripe"
                    ],
                    [
                        "text",
                        "quote-bg"
                    ],
                    [
                        "flag-ink",
                        "flag-bg"
                    ],
                    [
                        "ask-ink",
                        "ask-bg"
                    ],
                    [
                        "ask-ink",
                        "ask-stripe"
                    ],
                    [
                        "text",
                        "answer-bg"
                    ],
                    [
                        "text",
                        "answer-stripe"
                    ]
                ]
            }
        }
    }
};
export const SITE_KEYS = Object.keys(tokens.sites);
/** Each site's map ramp on the page surface (0.10.0), the values of --map-1 to --map-7 and --map-na. */
export const MAP_RAMPS = {
    "ukdemographics": {
        "light": {
            "steps": [
                "#a6aedd",
                "#8b95d3",
                "#737cc4",
                "#5d65af",
                "#4a5094",
                "#383d74",
                "#282c52"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#444972",
                "#565e98",
                "#6b74bb",
                "#828cda",
                "#9ba6f2",
                "#b7c2ff",
                "#d5deff"
            ],
            "na": "#262d34"
        }
    },
    "ukelections": {
        "light": {
            "steps": [
                "#ccab81",
                "#bd9156",
                "#ab782d",
                "#956100",
                "#7c4c00",
                "#613a00",
                "#452a00"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#64471e",
                "#845a1c",
                "#a27024",
                "#be8839",
                "#d7a25a",
                "#ecbe82",
                "#fedbaf"
            ],
            "na": "#262d34"
        }
    },
    "ukfoodhygiene": {
        "light": {
            "steps": [
                "#85c0aa",
                "#58ad91",
                "#279879",
                "#008263",
                "#006b4e",
                "#00533c",
                "#003b2b"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#1d5947",
                "#15745b",
                "#199071",
                "#35aa89",
                "#5bc3a2",
                "#86dbbe",
                "#b4f1da"
            ],
            "na": "#262d34"
        }
    },
    "ukschoolholidaydates": {
        "light": {
            "steps": [
                "#cdaa81",
                "#be9057",
                "#ac772f",
                "#966001",
                "#7d4b00",
                "#623900",
                "#462900"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#65461f",
                "#855a1e",
                "#a46f25",
                "#c0873b",
                "#d8a15b",
                "#edbd83",
                "#ffdab0"
            ],
            "na": "#262d34"
        }
    },
    "asylumstats": {
        "light": {
            "steps": [
                "#8ab7d9",
                "#62a1ce",
                "#3d8bbe",
                "#1a74a9",
                "#005e8f",
                "#004870",
                "#04344f"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#27526f",
                "#2a6a94",
                "#3483b6",
                "#4a9cd3",
                "#69b6ec",
                "#8fcffe",
                "#b9e8ff"
            ],
            "na": "#262d34"
        }
    },
    "aidoge": {
        "light": {
            "steps": [
                "#81bbd3",
                "#53a6c6",
                "#1e90b5",
                "#0079a0",
                "#006386",
                "#004c69",
                "#00374b"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#19546a",
                "#0b6e8c",
                "#0c88ad",
                "#2ca2c9",
                "#55bbe2",
                "#81d4f5",
                "#b1ecff"
            ],
            "na": "#262d34"
        }
    },
    "ukcounciltax": {
        "light": {
            "steps": [
                "#88bfa5",
                "#5eac8a",
                "#349871",
                "#00815b",
                "#006a47",
                "#005336",
                "#003b27"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#235943",
                "#217455",
                "#2a8f6a",
                "#41aa81",
                "#63c39a",
                "#8cdab7",
                "#b8f0d5"
            ],
            "na": "#262d34"
        }
    },
    "councilintel": {
        "light": {
            "steps": [
                "#7dbdcd",
                "#4ba8bf",
                "#0093ad",
                "#007c97",
                "#00667f",
                "#004f63",
                "#003846"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#115665",
                "#007085",
                "#008ba4",
                "#14a5c0",
                "#4abed9",
                "#7bd6ed",
                "#adedff"
            ],
            "na": "#262d34"
        }
    },
    "careatlas": {
        "light": {
            "steps": [
                "#9bb1de",
                "#7c99d4",
                "#6182c5",
                "#4a6bb0",
                "#385595",
                "#2a4175",
                "#1e2f53"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#3a4c73",
                "#486299",
                "#5a79bc",
                "#6f92da",
                "#8aacf3",
                "#a8c7ff",
                "#cae2ff"
            ],
            "na": "#262d34"
        }
    },
    "ukcouncils": {
        "light": {
            "steps": [
                "#8db6db",
                "#68a0d0",
                "#4689c1",
                "#2872ab",
                "#125c91",
                "#094772",
                "#0c3351"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#2b5070",
                "#316896",
                "#3d81b8",
                "#529ad6",
                "#70b4ee",
                "#94cdff",
                "#bde7ff"
            ],
            "na": "#262d34"
        }
    },
    "ukai": {
        "light": {
            "steps": [
                "#85c0aa",
                "#58ad91",
                "#279879",
                "#008263",
                "#006b4e",
                "#00533c",
                "#003b2b"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#1d5947",
                "#15745b",
                "#199071",
                "#35aa89",
                "#5bc3a2",
                "#86dbbe",
                "#b4f1da"
            ],
            "na": "#262d34"
        }
    },
    "lancashireai": {
        "light": {
            "steps": [
                "#d9a0a1",
                "#cd8284",
                "#bc666a",
                "#a54e54",
                "#8b3b40",
                "#6d2b30",
                "#4d2023"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#6e3d3f",
                "#914c4f",
                "#b35e62",
                "#d17579",
                "#ea9093",
                "#feaeb0",
                "#ffd0d0"
            ],
            "na": "#262d34"
        }
    },
    "tourdefrancelancashire": {
        "light": {
            "steps": [
                "#daa09e",
                "#cd8280",
                "#bc6765",
                "#a64f4e",
                "#8b3b3b",
                "#6d2c2c",
                "#4d2020"
            ],
            "na": "#e9ecef"
        },
        "dark": {
            "steps": [
                "#6e3d3c",
                "#914c4b",
                "#b35f5d",
                "#d17673",
                "#ea908e",
                "#feafac",
                "#ffd0cd"
            ],
            "na": "#262d34"
        }
    }
};
/** One scheme's map ramp for a site or accented skin, as plain hex; the default site's for none. */
export function mapRamp(theme, key) {
    return MAP_RAMPS[key ?? "ukdemographics"]?.[theme] ?? MAP_RAMPS["ukdemographics"][theme];
}
/** A map ramp under its token names, map-1 to map-7 and map-na, for a palette. */
function mapNames(theme, key) {
    const r = mapRamp(theme, key);
    return { ...Object.fromEntries(r.steps.map((v, i) => [`map-${i + 1}`, v])), "map-na": r.na };
}
/** The canonical party key for a name as the data holds it: an alias resolves, anything else is kept. */
export function partyKey(name) {
    return tokens.party.aliases[name] ?? name;
}
/** The one party colour lookup. Aliases resolve to their canonical name first. */
export function partyColour(name) {
    return tokens.party.colours[partyKey(name)] ?? tokens.party.default;
}
/** The name a label prints. A verbatim key that carries a spaced hyphen has a display form; others print as given. */
export function partyName(name) {
    return tokens.party.display[partyKey(name)] ?? name;
}
/** Every colour for one theme and site, as plain hex, for renderers that cannot read CSS. */
export function palette(theme, site = "ukdemographics") {
    const s = tokens.sites[site];
    const accent = theme === "light"
        ? { accent: s.deep, "accent-bright": s.bright, "accent-wash": s.wash }
        : { accent: s.bright, "accent-bright": s.bright, "accent-wash": s.darkWash };
    return { ...tokens.color[theme], ...accent, ...mapNames(theme, site) };
}
export const SKIN_KEYS = Object.keys(tokens.skins.sites);
export const PRINT_KEYS = Object.keys(tokens.print.sheets);
/** One print sheet: its page box, faces, type sizes, leading and colours. */
export function printSheet(key = "brief") {
    return tokens.print.sheets[key];
}
/** One site's skin: its register's skin under its own values. */
export function skin(key) {
    const entry = tokens.skins.sites[key];
    const base = tokens.skins.registers[entry.register].skin ?? {};
    return { ...base, ...entry };
}
/** Every colour for one theme and skin, as plain hex: the kit's colours with the skin's paper as bg, bg-subtle and border, and the skin's accent where it has one. */
export function skinPalette(theme, key) {
    const s = skin(key);
    const base = key in tokens.sites ? palette(theme, key) : { ...tokens.color[theme], ...mapNames(theme, key) };
    const p = s.paper[theme];
    const out = { ...base, bg: p.paper, "bg-subtle": p.warm, border: p.line, paper: p.paper, "paper-warm": p.warm, "paper-line": p.line };
    if (s.accent) {
        Object.assign(out, theme === "light"
            ? { accent: s.accent.deep, "accent-bright": s.accent.bright, "accent-wash": s.accent.wash }
            : { accent: s.accent.bright, "accent-bright": s.accent.bright, "accent-wash": s.accent.darkWash });
    }
    Object.assign(out, s.overrides?.[theme] ?? {});
    if (s.desk)
        for (const [k, v] of Object.entries(s.desk[theme]))
            out[k === "ground" ? "ground" : `ground-${k}`] = v;
    return out;
}
/** The skins that have a desk. */
export const DESK_KEYS = SKIN_KEYS.filter((k) => !!skin(k).desk);
/** Every colour on a skin's desk, as plain hex: the skin palette with the kit's names pointed at the desk, as the [data-ground="desk"] rule does. */
export function deskPalette(theme, key) {
    const s = skin(key);
    if (!s.desk)
        throw new Error(`the ${key} skin has no desk`);
    const base = skinPalette(theme, key), d = s.desk[theme];
    const out = { ...base };
    for (const [name, ref] of Object.entries(tokens.skins.desk.names)) {
        out[name] = ref.startsWith("dark:") ? (d[ref.slice(5)] ?? tokens.color.dark[ref.slice(5)])
            : ref.startsWith("kit:") ? base[ref.slice(4)]
                : d[ref];
    }
    // A map on a desk takes the dark scheme's ramp: the desk is dark in both themes.
    return { ...out, ...mapNames("dark", key) };
}

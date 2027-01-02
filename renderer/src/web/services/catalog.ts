import type { Service } from "./services";

/** In the order they are listed. The boss ones are the site's own groups. */
export const SECTIONS = [
  { id: "pinnacle", icon: "pinnacle-boss", category: "boss-carries" },
  { id: "trials", icon: "balbala-coin", category: "boss-carries" },
  { id: "expedition", icon: "olroths-saga", category: "boss-carries" },
  { id: "bosses", icon: "pinnacle-boss", category: "boss-carries" },
  { id: "ascendancy", icon: "victorious-fate", category: "boss-carries" },
  { id: "leveling", icon: "experience", category: "boss-carries" },
  { id: "challenges", icon: "challenge-totem", category: "challenges" },
  { id: "other", icon: "atlas", category: null },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

/** What opens each fight, as in PoEden's marketplace.config.json. */
const BOSSES: Array<{ name: string; section: SectionId; icons: string[] }> = [
  {
    name: "arbiter of ash",
    section: "pinnacle",
    icons: [
      "faded-crisis-fragment",
      "weathered-crisis-fragment",
      "ancient-crisis-fragment",
    ],
  },
  {
    name: "arbiter of divinity",
    section: "pinnacle",
    icons: ["origin-spark", "origin-cradle"],
  },
  { name: "bodach", section: "pinnacle", icons: ["ritual-effigy"] },
  { name: "tangmazu", section: "pinnacle", icons: ["tangmazu-key"] },
  { name: "kulemak", section: "pinnacle", icons: ["kulemaks-invitation"] },
  {
    name: "king in the mists",
    section: "pinnacle",
    icons: ["an-audience-with-the-king"],
  },
  { name: "xesht", section: "pinnacle", icons: ["breachlord-sac"] },
  { name: "aberration", section: "pinnacle", icons: ["kalguuran-triskellion"] },
  {
    name: "pinnacle abyssal boss",
    section: "pinnacle",
    icons: ["poe1/abyssal-boss"],
  },
  { name: "simulacrum", section: "pinnacle", icons: ["simulacrum"] },
  { name: "zarokh", section: "trials", icons: ["balbala-coin"] },
  {
    name: "trialmaster",
    section: "trials",
    icons: ["deadly-fate", "cowardly-fate", "victorious-fate"],
  },
  { name: "olroth", section: "expedition", icons: ["olroths-saga"] },
  { name: "uhtred", section: "expedition", icons: ["uhtreds-saga"] },
  { name: "styrn", section: "expedition", icons: ["pinnacle-boss"] },
];

const iconUrl = (name: string) =>
  name.startsWith("poe1/")
    ? `/images/${name}.webp`
    : `/images/services/${name}.webp`;

/** Where a service is listed and what it is drawn with. */
export function lookOf({ category, title }: Service): {
  section: SectionId;
  icons: string[];
} {
  const { section, icons } = find(category, title.toLowerCase());
  return { section, icons: icons.map(iconUrl) };
}

/** Said on its button, so that nobody takes the service for an item */
const CONTACT: Partial<Record<SectionId, string>> = {
  leveling: "contact_leveling",
  challenges: "contact_challenge",
  other: "contact_service",
};
export const contactLabelOf = (service: Service) =>
  CONTACT[lookOf(service).section] ?? "contact_carry";

function find(
  category: string,
  title: string,
): { section: SectionId; icons: string[] } {
  switch (category) {
    case "boss-carries":
      return (
        BOSSES.find((boss) => title.includes(boss.name)) ?? {
          section: "bosses",
          icons: ["pinnacle-boss"],
        }
      );
    case "challenges":
      return { section: "challenges", icons: ["challenge-totem"] };
    case "leveling-mapping":
      // The site keeps both in one category.
      if (!title.includes("ascendanc")) {
        return { section: "leveling", icons: ["experience"] };
      }
      if (title.includes("sekhema")) {
        return { section: "ascendancy", icons: ["balbala-coin"] };
      }
      if (title.includes("chaos")) {
        return {
          section: "ascendancy",
          icons: ["deadly-fate", "cowardly-fate", "victorious-fate"],
        };
      }
      return { section: "ascendancy", icons: ["victorious-fate"] };
    default:
      return { section: "other", icons: ["atlas"] };
  }
}

export interface ServiceSection {
  id: SectionId;
  icon: string;
  /** The same section on the site. */
  url: string | null;
  services: Service[];
}

/** Keeps the order of `services` inside each section. */
export function bySection(services: readonly Service[]): ServiceSection[] {
  const lists = new Map<SectionId, Service[]>();
  for (const service of services) {
    const { section } = lookOf(service);
    const list = lists.get(section);
    if (list) list.push(service);
    else lists.set(section, [service]);
  }
  return SECTIONS.filter(({ id }) => lists.has(id)).map((section) => ({
    id: section.id,
    icon: iconUrl(section.icon),
    url:
      section.category &&
      `https://poeden.com/marketplace/services?category=${section.category}`,
    services: lists.get(section.id)!,
  }));
}

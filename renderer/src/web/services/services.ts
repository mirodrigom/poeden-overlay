import { poeden } from "@/web/background/Poeden";
import type { Game } from "@/web/Config";
import { lookOf } from "./catalog";

/**
 * `overlay`: has it open and gets the request in the game. `site`: has PoEden
 * open. The others are offline, and cannot be contacted.
 */
export type SellerPresence = "overlay" | "site" | "today" | "away";

export interface Service {
  id: string;
  category: string;
  title: string;
  description: string;
  price: {
    amount: number | null;
    currency: "chaos" | "divine" | "exalted";
  };
  mapOwner: "seller" | "buyer" | null;
  /** Players who closed a deal for this service in the last 30 days */
  contacts?: number;
  seller: {
    /** Missing in old answers of PoEden */
    presence?: SellerPresence;
    region: string | null;
    vouches: number;
    positive: number;
    negative: number;
  };
  postedAt: number;
}

export type ServiceGroup =
  "all" | "bosses" | "ascendancy" | "leveling" | "challenges" | "other";
export type ServiceSort = "price" | "reputation" | "newest";

/** Units of each currency in one divine. */
export type DivineRates = Partial<Record<"chaos" | "exalted", number>>;

const PAGE_SIZE = 50;
const MAX_PAGES = 4;

export async function fetchServices(
  game: Game,
  league: string,
): Promise<{ services: Service[]; total: number }> {
  const services = new Map<string, Service>();
  let total = 0;
  for (let page = 1, last = 1; page <= last; ++page) {
    const res = await poeden<{
      services: Service[];
      total: number;
      totalPages: number;
    }>("services", { realm: game, league, page, limit: PAGE_SIZE });
    // By id: a listing posted meanwhile moves the others to the next page.
    for (const service of res.services) services.set(service.id, service);
    total = res.total;
    last = Math.min(res.totalPages, MAX_PAGES);
  }
  return { services: [...services.values()], total };
}

export interface Contact {
  message: string;
  characterKnown: boolean;
  /** These are missing in old answers of PoEden. */
  whisperId?: string;
  sellerPresence?: SellerPresence;
  /** Who the seller invites */
  yourCharacter?: string | null;
}

/** An old answer of PoEden does not say it, and does not stop anyone. */
export const isOffline = ({ seller }: Service) =>
  seller.presence === "today" || seller.presence === "away";
const isOnline = ({ seller }: Service) =>
  seller.presence === "overlay" || seller.presence === "site";

/** The sellers that can answer now, before the others. Keeps the order. */
export function onlineFirst(services: readonly Service[]): Service[] {
  return [
    ...services.filter(isOnline),
    ...services.filter((service) => !isOnline(service)),
  ];
}

/** Also sends the request to the overlay of the seller. */
export async function contactSeller(id: string) {
  return await poeden<Contact>(
    `services/${id}/contact`,
    {},
    { method: "POST" },
  );
}

export function groupOf(service: Service): Exclude<ServiceGroup, "all"> {
  const { section } = lookOf(service);
  switch (section) {
    case "pinnacle":
    case "trials":
    case "expedition":
      return "bosses";
    default:
      return section;
  }
}

/** Services with the same title, such as all the ones of one boss */
export interface ServiceType {
  title: string;
  contacts: number;
  services: Service[];
}

/** Keeps the order of `services`, also between types. */
export function byType(services: readonly Service[]): ServiceType[] {
  const types = new Map<string, ServiceType>();
  for (const service of services) {
    const { title, contacts = 0 } = service;
    const type = types.get(title);
    if (type) type.services.push(service);
    else types.set(title, { title, contacts, services: [service] });
  }
  return [...types.values()];
}

const MAX_POPULAR = 8;
/** One curious player does not make a service popular. */
const MIN_CONTACTS = 2;

/** The ones with more deals first */
export function popularTypes(types: readonly ServiceType[]): ServiceType[] {
  return types
    .filter(({ contacts }) => contacts >= MIN_CONTACTS)
    .sort((a, b) => b.contacts - a.contacts)
    .slice(0, MAX_POPULAR);
}

export function priceInDivines(
  { amount, currency }: Service["price"],
  rates: DivineRates,
): number | null {
  if (amount == null) return null;
  if (currency === "divine" || amount === 0) return amount;
  const rate = rates[currency];
  return rate ? amount / rate : null;
}

export function selectServices(
  services: readonly Service[],
  opts: {
    group: ServiceGroup;
    search: string;
    sort: ServiceSort;
    rates: DivineRates;
  },
): Service[] {
  const words = opts.search.toLowerCase().split(/\s+/).filter(Boolean);
  const score = ({ seller }: Service) => seller.positive - seller.negative;
  // Prices that cannot be compared go last instead of looking like a bargain.
  const price = (service: Service) =>
    priceInDivines(service.price, opts.rates) ?? Infinity;

  return services
    .filter((service) => {
      if (opts.group !== "all" && groupOf(service) !== opts.group) return false;
      const text = `${service.title} ${service.description}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => {
      if (opts.sort === "newest") return b.postedAt - a.postedAt;
      const byScore = score(b) - score(a);
      const [pa, pb] = [price(a), price(b)];
      const byPrice = pa === pb ? 0 : pa - pb;
      return opts.sort === "price" ? byPrice || byScore : byScore || byPrice;
    });
}

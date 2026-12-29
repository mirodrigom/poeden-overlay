import { poeden } from "@/web/background/Poeden";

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
  seller: {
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
  league: string,
): Promise<{ services: Service[]; total: number }> {
  const services = new Map<string, Service>();
  let total = 0;
  for (let page = 1, last = 1; page <= last; ++page) {
    const res = await poeden<{
      services: Service[];
      total: number;
      totalPages: number;
    }>("services", { realm: "poe2", league, page, limit: PAGE_SIZE });
    // By id: a listing posted meanwhile moves the others to the next page.
    for (const service of res.services) services.set(service.id, service);
    total = res.total;
    last = Math.min(res.totalPages, MAX_PAGES);
  }
  return { services: [...services.values()], total };
}

export async function contactSeller(id: string) {
  return await poeden<{ message: string; characterKnown: boolean }>(
    `services/${id}/contact`,
    {},
    { method: "POST" },
  );
}

export function groupOf(service: Service): Exclude<ServiceGroup, "all"> {
  switch (service.category) {
    case "boss-carries":
      return "bosses";
    case "challenges":
      return "challenges";
    case "leveling-mapping":
      // The site keeps both in one category.
      return /ascendanc/i.test(service.title) ? "ascendancy" : "leveling";
    default:
      return "other";
  }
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

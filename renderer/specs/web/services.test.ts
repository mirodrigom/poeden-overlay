import { replyTo } from "@/web/services/whispers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@specs/vitest.setup";
import { Host } from "@/web/background/IPC";
import { existsSync } from "node:fs";
import { bySection, contactLabelOf, lookOf } from "@/web/services/catalog";
import {
  byType,
  contactSeller,
  fetchServices,
  groupOf,
  isOffline,
  onlineFirst,
  popularTypes,
  priceInDivines,
  selectServices,
  type SellerPresence,
  type Service,
} from "@/web/services/services";

function service(id: string, over: Partial<Service> = {}): Service {
  return {
    id,
    category: "boss-carries",
    title: id,
    description: "",
    price: { amount: 1, currency: "divine" },
    mapOwner: null,
    seller: { region: null, vouches: 0, positive: 0, negative: 0 },
    postedAt: 0,
    ...over,
  };
}
const poeden = vi.mocked(Host.poeden);
const answer = (data: unknown) => new Response(JSON.stringify({ data }));
const ids = (list: Service[]) => list.map((s) => s.id);
const rates = { chaos: 50, exalted: 200 };

beforeEach(() => {
  poeden.mockReset();
});

describe("fetchServices", () => {
  it("joins pages without repeating a service that moved", async () => {
    const pages = [
      [service("a"), service("b")],
      [service("b"), service("c")],
    ];
    poeden.mockImplementation(async (url) => {
      const page = Number(new URLSearchParams(url.split("?")[1]).get("page"));
      return answer({ services: pages[page - 1], total: 3, totalPages: 2 });
    });
    const res = await fetchServices("poe2", "Standard");
    expect(ids(res.services)).toEqual(["a", "b", "c"]);
    expect(res.total).toBe(3);
  });

  it("stops after 4 pages", async () => {
    poeden.mockImplementation(async () =>
      answer({ services: [], total: 5000, totalPages: 100 }),
    );
    await fetchServices("poe2", "Standard");
    expect(poeden).toHaveBeenCalledTimes(4);
  });
});

describe("contactSeller", () => {
  it("shows what PoEden says when it refuses", async () => {
    poeden.mockResolvedValue(
      new Response(JSON.stringify({ message: "Not available" }), {
        status: 404,
      }),
    );
    await expect(contactSeller("x")).rejects.toThrow("Not available");
  });
});

describe("groupOf", () => {
  it("separates ascendancies from leveling", () => {
    const category = "leveling-mapping";
    const title = "4th Ascendancy carry";
    expect(groupOf(service("a", { category, title }))).toBe("ascendancy");
    expect(groupOf(service("b", { category, title: "1-60" }))).toBe("leveling");
  });
});

describe("onlineFirst", () => {
  const from = (id: string, presence?: SellerPresence) =>
    service(id, { seller: { ...service(id).seller, presence } });

  it("puts first who can answer now, and only stops the ones who are offline", () => {
    const list = [
      from("away", "away"),
      from("old answer"),
      from("site", "site"),
      from("today", "today"),
      from("overlay", "overlay"),
    ];
    expect(ids(onlineFirst(list))).toEqual([
      "site",
      "overlay",
      "away",
      "old answer",
      "today",
    ]);
    expect(ids(list.filter(isOffline))).toEqual(["away", "today"]);
  });
});

describe("the most popular", () => {
  const list = [
    service("a", { title: "Xesht", contacts: 3 }),
    service("b", { title: "Leech XP", contacts: 1 }),
    service("c", { title: "The Bodach", contacts: 9 }),
    service("d", { title: "Xesht", contacts: 3 }),
    // From a PoEden that does not count them yet
    service("e", { title: "Simulacrum" }),
  ];

  it("joins the offers of one service", () => {
    expect(byType(list).map((x) => [x.title, ids(x.services)])).toEqual([
      ["Xesht", ["a", "d"]],
      ["Leech XP", ["b"]],
      ["The Bodach", ["c"]],
      ["Simulacrum", ["e"]],
    ]);
  });

  it("puts first what more players asked for, without the odd one", () => {
    const titles = popularTypes(byType(list)).map((x) => x.title);
    expect(titles).toEqual(["The Bodach", "Xesht"]);
  });
});

describe("bySection", () => {
  const leveling = { category: "leveling-mapping" };
  // Titles as the site publishes them.
  const list = [
    service("Challenge 3", { category: "challenges" }),
    service("Leech XP", leveling),
    service("4th Ascendancy (Trial of Chaos)", leveling),
    service("4th Ascendancy (Trial of the Sekhemas)", leveling),
    service("A boss added later"),
    service("Styrn, Fallen Knight of Aldur"),
    service("Uhtred, The Stardrinker"),
    service("Olroth, Origin of the Fall"),
    service("The Trialmaster"),
    service("Zarokh, the Temporal"),
    service("Simulacrum"),
    service("The Aberration"),
    service("Xesht, We That Are One"),
    service("The King in the Mists"),
    service("Vessel of Kulemak"),
    service("Tangmazu, The Raven Trickster"),
    service("The Bodach"),
    service("The Arbiter of Divinity"),
    service("The Arbiter of Ash"),
    service("Hideout", { category: "new-category" }),
  ];

  it("lists sections in a fixed order and loses no service", () => {
    const sections = bySection(list);
    expect(sections.map((s) => [s.id, s.services.length])).toEqual([
      ["pinnacle", 9],
      ["trials", 2],
      ["expedition", 3],
      ["bosses", 1],
      ["ascendancy", 2],
      ["leveling", 1],
      ["challenges", 1],
      ["other", 1],
    ]);
  });

  it("keeps the chosen sort inside a section", () => {
    const [pinnacle] = bySection([service("Xesht"), service("The Bodach")]);
    expect(ids(pinnacle.services)).toEqual(["Xesht", "The Bodach"]);
  });

  it("only uses icons that ship with the app", () => {
    const icons = [
      ...list.flatMap((s) => lookOf(s).icons),
      ...bySection(list).map((s) => s.icon),
    ];
    expect(icons.filter((icon) => !existsSync(`public${icon}`))).toEqual([]);
  });
});

describe("priceInDivines", () => {
  it("converts, and does not guess without a rate", () => {
    const price = { amount: 100, currency: "chaos" } as const;
    expect(priceInDivines(price, rates)).toBe(2);
    expect(priceInDivines(price, {})).toBeNull();
    expect(priceInDivines({ ...price, amount: null }, rates)).toBeNull();
  });
});

describe("selectServices", () => {
  const all = { group: "all", search: "", sort: "price", rates } as const;

  it("compares prices across currencies, unknown ones last", () => {
    const list = [
      service("ask", { price: { amount: null, currency: "divine" } }),
      service("1div"),
      service("100ex", { price: { amount: 100, currency: "exalted" } }),
      service("free", { price: { amount: 0, currency: "chaos" } }),
    ];
    expect(ids(selectServices(list, all))).toEqual([
      "free",
      "100ex",
      "1div",
      "ask",
    ]);
  });

  it("sorts by reputation counting bad reviews", () => {
    const seller = { region: null, vouches: 10 };
    const list = [
      service("mixed", { seller: { ...seller, positive: 9, negative: 8 } }),
      service("good", { seller: { ...seller, positive: 5, negative: 0 } }),
    ];
    const res = selectServices(list, { ...all, sort: "reputation" });
    expect(ids(res)).toEqual(["good", "mixed"]);
  });

  it("finds every word in the title or description", () => {
    const list = [
      service("a", { title: "Arbiter carry", description: "Fast, EU" }),
      service("b", { title: "Arbiter carry", description: "US" }),
    ];
    const res = selectServices(list, { ...all, search: "eu arbiter" });
    expect(ids(res)).toEqual(["a"]);
  });
});

describe("replyTo", () => {
  it("is one line for the character", () => {
    const whisper = {
      id: "1",
      player: "Monk",
      character: "Monk",
      about: "Carry\nx",
      confirmed: false,
      whisperedAt: 0,
    };
    expect(replyTo(whisper)).toBe("@Monk Hi! About: Carry x (PoEden)");
    expect(replyTo({ ...whisper, about: null })).toBe("@Monk Hi! (PoEden)");
  });
});

it("the button says what kind of service it is", () => {
  const label = (category: string, title: string) =>
    contactLabelOf(service("a", { category, title }));
  expect(label("boss-carries", "The Arbiter of Ash")).toBe("contact_carry");
  expect(label("leveling-mapping", "4th Ascendancy")).toBe("contact_carry");
  expect(label("leveling-mapping", "1-70")).toBe("contact_leveling");
  expect(label("challenges", "12 of 40")).toBe("contact_challenge");
  expect(label("custom", "Anything")).toBe("contact_service");
});

import { beforeEach, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { setupTests } from "@specs/vitest.setup";

const unique = `Item Class: Rings
Rarity: Unique
Not Released Yet
Ruby Ring
--------
Item Level: 80
`;
const rare = `Item Class: Rings
Rarity: Rare
Some Name
Not Released Ring
--------
Item Level: 80
`;

const currency = `Item Class: Stackable Currency
Rarity: Currency
Not Released Orb
--------
Stack Size: 1/20
`;

describe("items newer than the bundled data", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("takes a unique from its own text", () => {
    const item = parseClipboard(unique)._unsafeUnwrap();
    expect(item.info.refName).toBe("Not Released Yet");
    expect(item.info.unique!.base).toBe("Ruby Ring");
  });

  it("takes the base of a rare from its own text", () => {
    const item = parseClipboard(rare)._unsafeUnwrap();
    expect(item.info.refName).toBe("Not Released Ring");
  });

  it("takes currency from its own text", () => {
    const item = parseClipboard(currency)._unsafeUnwrap();
    expect(item.info.refName).toBe("Not Released Orb");
  });

  it("does not search by a translated name", async () => {
    setupTests({ language: "es" });
    expect(parseClipboard(rare).isErr()).toBe(true);
  });
});

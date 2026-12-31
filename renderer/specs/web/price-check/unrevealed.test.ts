import { beforeEach, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { getDetailsId } from "@/web/price-check/trends/getDetailsId";
import { setupTests } from "@specs/vitest.setup";
import { HeartOfTheWell } from "@specs/Parser/items";

describe("price of a unique with unrevealed modifiers", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("is not that of the revealed ones", () => {
    const item = parseClipboard(HeartOfTheWell.rawText)._unsafeUnwrap();
    expect(getDetailsId(item)).toBeUndefined();
  });

  it("is still found once they are revealed", () => {
    const text = HeartOfTheWell.rawText
      .replaceAll('"Veiled"', '"Lich\'s"')
      .replace(/Desecrated (Prefix|Suffix)/g, "10% increased Damage");
    const item = parseClipboard(text)._unsafeUnwrap();
    expect(getDetailsId(item)).toEqual({
      ns: "UNIQUE",
      name: "Heart of the Well",
      variant: "Diamond",
    });
  });
});

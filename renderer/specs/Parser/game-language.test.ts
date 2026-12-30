import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { gameLanguageOf, wrongLanguageError } from "@/parser/game-language";
import { parseClipboard } from "@/parser";
import { loadData } from "@/poe1/data";
import { parseClipboard as parsePoe1 } from "@/poe1/parser";
import { LANGUAGES } from "@/web/language";

const BOW = `Clase de objeto: Arcos
Rareza: Raro
Lluvia de aflicción
Arco recurvo
--------
Daño físico: 22-45 (augmented)
Probabilidad de impacto crítico: 5.00%
Ataques por segundo: 1.20 (augmented)
--------
Requiere: Nivel 16, 31 Des
--------
Nivel de objeto: 20`;

const languageOf = (lines: string[], current = "en") =>
  gameLanguageOf(wrongLanguageError(lines, current) ?? "");

describe("item in another language", () => {
  it("knows every language of the overlay by the texts of the game", async () => {
    for (const lang of Object.keys(LANGUAGES)) {
      const file = readFileSync(
        `public/data/${lang}/client_strings.js`,
        "utf8",
      );
      const itemClass = /^\s*"?ITEM_CLASS"?: ['"](.+)['"],$/m
        .exec(file)![1]
        .replaceAll("\\", "");
      const other = lang === "en" ? "es" : "en";
      expect(languageOf([`${itemClass}X`], other), lang).toBe(lang);
      expect(languageOf([`${itemClass}X`], lang), lang).toBeUndefined();
    }
  });

  it("uses the rarity when the item has no class", () => {
    expect(languageOf(["Rareza: Gema", "X"])).toBe("es");
    expect(languageOf(["Rarity: Gem", "X"])).toBeUndefined();
  });

  it("is not the error of a text that is not an item", () => {
    expect(languageOf(["hello"])).toBeUndefined();
    expect(languageOf([])).toBeUndefined();
    expect(gameLanguageOf("item.parse_error")).toBeUndefined();
  });
});

describe("Path of Exile 2", () => {
  it("says the language, and reads the item after changing to it", async () => {
    setupTests();
    await init("en");
    expect(gameLanguageOf(parseClipboard(BOW)._unsafeUnwrapErr())).toBe("es");

    setupTests({ language: "es" });
    await init("es");
    expect(parseClipboard(BOW)._unsafeUnwrap().info.refName).toBe(
      "Recurve Bow",
    );
  });
});

describe("Path of Exile 1", () => {
  beforeEach(async () => {
    setupTests({ language: "es" });
    await loadData("es");
  });

  it("says the language", () => {
    expect(gameLanguageOf(parsePoe1(BOW)._unsafeUnwrapErr())).toBe("es");
  });

  it("does not say it for English, which Spanish uses for its data", () => {
    const text = "Item Class: Rings\nRarity: Rare";
    expect(parsePoe1(text)._unsafeUnwrapErr()).toBe("item.parse_error");
  });
});

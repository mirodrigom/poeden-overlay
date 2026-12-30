const WRONG_LANGUAGE = "item.wrong_language";

/** The first lines of an item, in every language of the game */
const LANGUAGE_DETECTOR = [
  {
    lang: "en",
    itemClassLine: "Item Class: ",
    rarityLine: "Rarity: ",
  },
  {
    lang: "ru",
    itemClassLine: "Класс предмета: ",
    rarityLine: "Редкость: ",
  },
  {
    lang: "fr",
    itemClassLine: "Classe d'objet: ",
    rarityLine: "Rareté: ",
  },
  {
    lang: "de",
    itemClassLine: "Gegenstandsklasse: ",
    rarityLine: "Seltenheit: ",
  },
  {
    lang: "pt",
    itemClassLine: "Classe do Item: ",
    rarityLine: "Raridade: ",
  },
  {
    lang: "es",
    itemClassLine: "Clase de objeto: ",
    rarityLine: "Rareza: ",
  },
  {
    lang: "th",
    itemClassLine: "ชนิดไอเทม: ",
    rarityLine: "Rarity: ",
  },
  {
    lang: "ko",
    itemClassLine: "아이템 종류: ",
    rarityLine: "아이템 희귀도: ",
  },
  {
    lang: "cmn-Hant",
    itemClassLine: "物品種類: ",
    rarityLine: "稀有度: ",
  },
  {
    lang: "cmn-Hans",
    itemClassLine: "物品类别: ",
    rarityLine: "Rarity: ",
  },
  {
    lang: "ja",
    itemClassLine: "アイテムクラス: ",
    rarityLine: "レアリティ: ",
  },
];

/**
 * The error for an item that is not in the language of the overlay. For that
 * one, or for a text that is not an item, there is no such error.
 */
export function wrongLanguageError(
  lines: string[],
  current: string,
): string | undefined {
  // Some languages share the line of the rarity, so it is only the second try.
  const found =
    LANGUAGE_DETECTOR.find((l) => lines[0]?.startsWith(l.itemClassLine)) ??
    LANGUAGE_DETECTOR.find((l) =>
      lines.slice(0, 2).some((line) => line.startsWith(l.rarityLine)),
    );
  return found && found.lang !== current
    ? `${WRONG_LANGUAGE}|${found.lang}`
    : undefined;
}

/** The language of the item, if that was the error */
export function gameLanguageOf(error: string): string | undefined {
  const [name, lang] = error.split("|");
  return name === WRONG_LANGUAGE ? lang : undefined;
}

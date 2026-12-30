import type { BookRecipe } from "@ipc/types";
import type { CommonCurrency } from "../ui/currencies";
import { RECIPES, type Recipe } from "./recipes";

export const RUNES = [...new Set(RECIPES.flatMap(({ runes }) => runes))].sort();

export const MIN_SLOTS = 2;
export const MAX_SLOTS = 10;

/** Without reading the log of the game: the one of the last maps */
const DEFAULT_AREA_LEVEL = 80;
/** From this size on, the book of the game leaves out the shortest recipes. */
const LARGE_REMNANT = 5;
const SHORTEST_IN_LARGE = 3;

export interface KnownRune {
  /** Counts from 1 */
  slot: number;
  rune: string;
}

export interface Offer {
  recipe: Recipe;
  /** In divines, for all the units. `null` when there is no price for it */
  value: number | null;
}

/** The recipes that use every rune that the remnant already has */
export function findRecipes(
  slots: number,
  runes: readonly KnownRune[],
  areaLevel = DEFAULT_AREA_LEVEL,
): Recipe[] {
  const shortest = slots >= LARGE_REMNANT ? SHORTEST_IN_LARGE : MIN_SLOTS;
  return RECIPES.filter((recipe) => {
    const [min, max] = recipe.areaLevel ?? [0, Infinity];
    return (
      recipe.runes.length >= shortest &&
      recipe.runes.length <= slots &&
      areaLevel >= min &&
      areaLevel <= max &&
      runes.every(({ slot, rune }) => recipe.runes[slot - 1] === rune)
    );
  });
}

const LEVELLED_GEMS = ["Uncut Skill Gem", "Uncut Spirit Gem"];

/**
 * The book does not say the level of these gems, and each level has its price.
 * Thaumaturgic Flux goes up with the area too, and its levels are known, so
 * this takes the same one. It is an estimate.
 */
export function estimateGem(
  reward: string,
  areaLevel = DEFAULT_AREA_LEVEL,
): string | null {
  if (!LEVELLED_GEMS.includes(reward)) return null;
  const flux = RECIPES.find(
    ({ reward, areaLevel: range }) =>
      reward.startsWith("Thaumaturgic Flux") &&
      range &&
      areaLevel >= range[0] &&
      areaLevel <= range[1],
  );
  const level = flux && /\(Level \d+\)/.exec(flux.reward);
  return level ? `${reward} ${level[0]}` : null;
}

/** The most valuable first, and the ones without a price at the end */
export function sortOffers(
  recipes: readonly Recipe[],
  priceOf: (reward: string) => number | undefined,
): Offer[] {
  return recipes
    .map((recipe) => {
      const price = priceOf(recipe.reward);
      return { recipe, value: price == null ? null : price * recipe.count };
    })
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
}

/** From this size on, the book puts the reward under the runes. */
const TWO_LINES = 6;

export interface BookPrice {
  box: BookRecipe["box"];
  /** If there is space for the price at the right of the runes */
  hasSpace: boolean;
  /** One, or the ones that an undiscovered recipe can be */
  offers: Offer[];
}

/** What each row of the book is worth */
export function priceBook(
  rows: readonly BookRecipe[],
  priceOf: (reward: string) => number | undefined,
  areaLevel?: number,
): BookPrice[] {
  const read = rows.map(({ runes }) =>
    runes.flatMap((rune, i) => (rune ? [{ slot: i + 1, rune }] : [])),
  );
  const discovered = new Set(
    rows.filter(({ runes }) => !runes.includes(null)).map(nameOfRow),
  );
  // All the recipes of the page have the rune of the remnant.
  const known = rows.flatMap(({ runes, known: slot }) => {
    const rune = slot && runes[slot - 1];
    return rune ? [{ slot, rune }] : [];
  })[0];

  return rows.map((row, i) => {
    const isDiscovered = !row.runes.includes(null);
    const runes = isDiscovered || !known ? read[i] : [...read[i], known];
    const recipes = runes.length
      ? findRecipes(row.runes.length, runes, areaLevel).filter(
          (recipe) =>
            recipe.runes.length === row.runes.length &&
            (isDiscovered || !discovered.has(nameOfRow(recipe))),
        )
      : [];
    return {
      box: row.box,
      hasSpace: row.runes.length >= TWO_LINES,
      offers: sortOffers(recipes, priceOf),
    };
  });
}

const nameOfRow = ({ runes }: { runes: Array<string | null> }) =>
  runes.join(" ");

/**
 * In the most valuable orb that gives 1 or more, as players say it. Below that,
 * in the cheapest one.
 */
export function toCurrency(
  divines: number,
  rates: { chaos?: number; exalted?: number },
): { amount: number; currency: CommonCurrency } {
  const options = [
    { amount: divines, currency: "divine" as const },
    ...(["chaos", "exalted"] as const).flatMap((currency) => {
      const rate = rates[currency];
      return rate ? [{ amount: divines * rate, currency }] : [];
    }),
  ].sort((a, b) => a.amount - b.amount);
  // 0.95 is shown as 1.
  return (
    options.find(({ amount }) => amount >= 0.95) ?? options[options.length - 1]
  );
}

export function runeImage(rune: string): string {
  return `/images/runes/${rune.toLowerCase()}.webp`;
}

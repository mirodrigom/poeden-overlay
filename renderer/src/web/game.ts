import { AppConfig, type Game } from "./Config";

export const GAMES: Array<{ id: Game; name: string; windowTitle: string }> = [
  { id: "poe1", name: "PoE 1", windowTitle: "Path of Exile" },
  { id: "poe2", name: "PoE 2", windowTitle: "Path of Exile 2" },
];

/** Each game keeps its own league. */
export function chooseGame(game: Game) {
  const config = AppConfig();
  if (config.game === game) return;

  const titleOf = (id: Game) => GAMES.find((g) => g.id === id)!.windowTitle;
  // Not when the player wrote another title.
  if (config.windowTitle === titleOf(config.game)) {
    config.windowTitle = titleOf(game);
  }
  [config.leagueId, config.otherLeagueId] = [
    config.otherLeagueId,
    config.leagueId,
  ];
  config.game = game;
}

import { existsSync } from "node:fs";
import { beforeEach, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { AppConfig } from "@/web/Config";
import { Host } from "@/web/background/IPC";
import { useLeagues } from "@/web/background/Leagues";
import { chooseGame } from "@/web/game";
import { currencyIcon } from "@/web/ui/currencies";

const poeden = vi.mocked(Host.poeden);
const answer = (names: string[]) =>
  new Response(
    JSON.stringify({
      data: { leagues: names.map((name) => ({ name, realm: "poe2" })) },
    }),
  );

beforeEach(() => {
  setupTests();
});

it("uses Standard without an account, then moves to the current league", async () => {
  const leagues = useLeagues();
  poeden.mockRejectedValueOnce(new Error("Connect your account"));
  await leagues.load();
  expect(leagues.selectedId.value).toBe("Standard");
  expect(leagues.selected.value?.id).toBe("Standard");
  expect(AppConfig().leagueId).toBeUndefined();

  poeden.mockResolvedValueOnce(
    answer(["Standard", "HC New League", "New League"]),
  );
  await leagues.load();
  expect(AppConfig().leagueId).toBe("New League");
});

it("has a league for each game", async () => {
  setupTests({
    game: "poe2",
    leagueId: "Runes",
    windowTitle: "Path of Exile 2",
  });
  poeden.mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        data: {
          leagues: [
            { name: "Runes", realm: "poe2" },
            { name: "Standard", realm: "poe2" },
            { name: "Mirage", realm: "poe1" },
            { name: "Standard", realm: "poe1" },
          ],
        },
      }),
    ),
  );
  const leagues = useLeagues();
  await leagues.load();
  expect(leagues.list.value.map(({ id }) => id)).toEqual(["Runes", "Standard"]);

  chooseGame("poe1");
  await leagues.load();
  poeden.mockClear();
  expect(AppConfig()).toMatchObject({
    windowTitle: "Path of Exile",
    otherLeagueId: "Runes",
  });
  chooseGame("poe2");
  expect(AppConfig()).toMatchObject({
    windowTitle: "Path of Exile 2",
    leagueId: "Runes",
  });
});

it("draws the orbs of the chosen game", () => {
  setupTests({ game: "poe2" });
  const poe2 = currencyIcon("divine");
  AppConfig().game = "poe1";
  const poe1 = currencyIcon("divine");
  expect(poe1).not.toBe(poe2);
  for (const icon of [poe1, poe2])
    expect(existsSync(`public${icon}`)).toBe(true);
});

it("keeps the league that the player chose", async () => {
  setupTests({ leagueId: "Standard" });
  poeden.mockResolvedValueOnce(answer(["New League", "Standard"]));
  await useLeagues().load();
  expect(AppConfig().leagueId).toBe("Standard");
});

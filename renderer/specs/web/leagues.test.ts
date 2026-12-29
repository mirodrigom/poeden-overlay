import { beforeEach, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { AppConfig } from "@/web/Config";
import { Host } from "@/web/background/IPC";
import { useLeagues } from "@/web/background/Leagues";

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

it("keeps the league that the player chose", async () => {
  setupTests({ leagueId: "Standard" });
  poeden.mockResolvedValueOnce(answer(["New League", "Standard"]));
  await useLeagues().load();
  expect(AppConfig().leagueId).toBe("Standard");
});

import { computed, shallowRef, readonly, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, type Config, type Game } from "@/web/Config";
import { poeden } from "./Poeden";

// pc-ggg, pc-garena
// const PERMANENT_SC = ['Standard', '標準模式']
// const PERMANENT_HC = ["Hardcore", "專家模式"];

// Enough to search on the trade site without a PoEden account.
const PERMANENT_LEAGUES = ["Standard", "Hardcore"];

interface League {
  id: string;
  isPopular: boolean;
  text: string;
}

export const useLeagues = createGlobalState(() => {
  const isLoading = shallowRef(false);
  const error = shallowRef<string | null>(null);
  const tradeLeagues = shallowRef<League[]>([]);
  let known: Array<{ name: string; realm: string }> = [];

  const selectedId = computed<string | undefined>({
    get() {
      if (!tradeLeagues.value.length) return undefined;
      return AppConfig().leagueId ?? tradeLeagues.value[0].id;
    },
    set(id) {
      AppConfig().leagueId = id;
    },
  });

  const selected = computed(() => {
    const leagueId = AppConfig().leagueId ?? selectedId.value;
    if (!leagueId) return undefined;
    const listed = tradeLeagues.value.find((league) => league.id === leagueId);
    return {
      id: leagueId,
      realm: AppConfig().realm,
      isPopular: !isPrivateLeague(leagueId) && Boolean(listed?.isPopular),
    };
  });

  async function load() {
    isLoading.value = true;
    error.value = null;

    try {
      const { leagues } = await poeden<{ leagues: typeof known }>("leagues");
      known = leagues;
      setLeagues(leaguesOf(AppConfig().game));
    } catch (e) {
      error.value = (e as Error).message;
      if (!tradeLeagues.value.length) listPermanent();
    } finally {
      isLoading.value = false;
    }
  }

  function leaguesOf(game: Game): string[] {
    const names = known
      .filter((league) => league.realm === game)
      .map((league) => league.name);
    if (!names.length) throw new Error("No leagues");
    return names;
  }

  function listPermanent() {
    const { leagueId } = AppConfig();
    // Not saved as the choice, so that the current league is picked later.
    listLeagues(
      leagueId && !PERMANENT_LEAGUES.includes(leagueId)
        ? [leagueId, ...PERMANENT_LEAGUES]
        : PERMANENT_LEAGUES,
    );
  }

  watch(
    // It can start before the configuration is loaded.
    () => (AppConfig() as Config | null)?.game,
    (game, before) => {
      if (!game || !before) return;
      if (known.length) setLeagues(leaguesOf(game));
      else listPermanent();
    },
    // Before anyone asks for data of the new game with the old league.
    { flush: "sync" },
  );

  function listLeagues(names: string[]) {
    tradeLeagues.value = names.map((name) => ({
      id: name,
      isPopular: true,
      text: name,
    }));
  }

  function setLeagues(names: string[]) {
    listLeagues(names);

    const current = AppConfig().leagueId;
    if (current && (names.includes(current) || isPrivateLeague(current))) {
      return;
    }
    selectedId.value =
      names.find(
        (name) => !PERMANENT_LEAGUES.includes(name) && !/^HC |\bHC$/.test(name),
      ) ?? names[0];
  }

  return {
    isLoading,
    error,
    selectedId,
    selected,
    list: readonly(tradeLeagues),
    load,
  };
});

function isPrivateLeague(id: string) {
  if (id.includes("Ruthless")) {
    return true;
  }
  return /\(PL\d+\)$/.test(id);
}

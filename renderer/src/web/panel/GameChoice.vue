<template>
  <div class="flex min-w-0 items-center gap-2" @mousedown.stop>
    <div class="flex shrink-0" role="radiogroup" :aria-label="t(':game')">
      <button
        v-for="game in GAMES"
        :key="game.id"
        type="button"
        role="radio"
        :aria-checked="app.game === game.id"
        class="h-8 border px-2"
        :class="
          app.game === game.id
            ? 'border-gold-600 bg-gold-700/40 text-gold-300'
            : 'border-gray-700 text-gray-500 hover:text-gray-100'
        "
        @click="choose(game.id)"
      >
        {{ game.name }}
      </button>
    </div>
    <select
      v-model="league"
      class="setting-select h-8 min-w-[6rem] max-w-[14rem] !py-0 text-gray-300"
      :aria-label="t('league')"
      @change="saveConfig()"
    >
      <option v-if="league && !isListed" :value="league">{{ league }}</option>
      <option v-for="{ id, text } in list" :key="id" :value="id">
        {{ text }}
      </option>
    </select>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import { useLeagues } from "@/web/background/Leagues";
import { AppConfig, pushHostConfig, saveConfig, type Game } from "../Config";
import { chooseGame, GAMES } from "../game";

const { t } = useI18nNs("panel");
const { list, selectedId: league } = useLeagues();
const app = computed(() => AppConfig());
const isListed = computed(() =>
  list.value.some(({ id }) => id === league.value),
);

function choose(game: Game) {
  chooseGame(game);
  saveConfig();
  pushHostConfig();
}
</script>

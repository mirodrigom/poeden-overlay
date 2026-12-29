<template>
  <setting-group :title="t('league')">
    <setting-row :label="t(':league')" group>
      <select
        v-model="leagueId"
        class="setting-select"
        :aria-label="t(':league')"
      >
        <option
          v-for="league in leagues.list.value"
          :key="league.id"
          :value="league.id"
        >
          {{ league.text }}
        </option>
        <option v-if="privateLeague" :value="privateLeague">
          {{ privateLeague }}
        </option>
      </select>
      <button
        class="btn-icon h-8 w-8"
        :aria-label="t(':reload_leagues')"
        :title="t(':reload_leagues')"
        :disabled="leagues.isLoading.value"
        @click="leagues.load"
      >
        <i class="fas fa-sync-alt"></i>
      </button>
    </setting-row>
    <p v-if="leagues.error.value" class="py-2 text-orange-400" role="alert">
      {{ t("app.leagues_failed") }}: {{ leagues.error.value }}
    </p>
    <setting-row :label="t(':private_league')">
      <input
        v-model.lazy.trim="privateLeague"
        placeholder="My League (PL12345)"
        class="setting-text w-56"
      />
    </setting-row>
  </setting-group>
  <setting-group :title="t(':search_by_default')">
    <setting-row :label="t(':listings')">
      <select v-model="price.listingType" class="setting-select">
        <option value="available">{{ t("Instant or Online") }}</option>
        <option value="securable">{{ t("Instant") }}</option>
        <option value="online">{{ t("Online") }}</option>
        <option value="any">{{ t("online_filter.offline_toggle") }}</option>
      </select>
    </setting-row>
    <setting-row :label="t(':priced_in')">
      <select v-model="price.defaultCurrency" class="setting-select">
        <option :value="null">{{ t("online_filter.currency_any") }}</option>
        <option value="exalted">
          {{ t("online_filter.currency_only_exalted") }}
        </option>
        <option value="chaos">
          {{ t("online_filter.currency_only_chaos") }}
        </option>
        <option value="divine">
          {{ t("online_filter.currency_only_div") }}
        </option>
        <option value="exalted_divine">
          {{ t("online_filter.currency_exalted_div") }}
        </option>
      </select>
    </setting-row>
    <setting-number
      v-model="price.searchStatRange"
      :label="t(':stat_range')"
      :help="t(':stat_range_help')"
      :min="0"
      :max="50"
      unit="%"
    />
    <setting-switch
      v-model="price.defaultAllSelected"
      :label="t(':all_stats')"
    />
    <setting-switch
      v-model="price.activateStockFilter"
      :label="t(':stock_filter')"
    />
  </setting-group>
  <setting-group :title="t(':price_window')">
    <setting-row v-if="AppConfig().game === 'poe2'" :label="t(':convert_to')">
      <select v-model="price.coreCurrency" class="setting-select">
        <option value="exalted">
          {{ t("online_filter.currency_only_exalted") }}
        </option>
        <option value="chaos">
          {{ t("online_filter.currency_only_chaos") }}
        </option>
      </select>
    </setting-row>
    <setting-switch
      v-model="price.tradeInOverlay"
      :label="t('poeden.trade_in_overlay')"
      :help="t('poeden.trade_in_overlay_help')"
    />
    <setting-switch v-model="price.alwaysShowTier" :label="t(':always_tier')" />
    <setting-switch v-model="price.showItemCheck" :label="t(':item_links')" />
    <setting-switch v-model="price.showCursor" :label="t(':cursor_mark')" />
  </setting-group>
  <setting-group
    v-if="savedAugments.length"
    :title="t(':saved_augments')"
    :help="t(':saved_augments_help')"
  >
    <setting-row
      v-for="group in savedAugments"
      :key="group.name"
      :label="group.name"
      group
    >
      <ui-item-img
        v-for="(augment, i) in group.augments"
        :key="i"
        :icon="augment ? augment.icon : '/images/augments/empty-socket.png'"
        :title="augment?.augment"
        class="h-8 w-8"
      />
      <button
        class="btn-icon h-8 w-8"
        :aria-label="t('panel.remove')"
        :title="t('panel.remove')"
        @click="price.savedAugments[group.name] = []"
      >
        <i class="fas fa-trash"></i>
      </button>
    </setting-row>
  </setting-group>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import { AUGMENT_DATA_BY_AUGMENT } from "@/assets/data";
import { useLeagues } from "@/web/background/Leagues";
import UiItemImg from "@/web/ui/UiItemImg.vue";
import { AppConfig } from "../Config";
import type { PriceCheckWidget } from "../overlay/widgets";
import SettingGroup from "./SettingGroup.vue";
import SettingNumber from "./SettingNumber.vue";
import SettingRow from "./SettingRow.vue";
import SettingSwitch from "./SettingSwitch.vue";

const { t } = useI18nNs("options");
const price = computed(() => AppConfig<PriceCheckWidget>("price-check")!);

const leagues = useLeagues();
const leagueId = leagues.selectedId;
const privateLeague = computed({
  get() {
    const id = AppConfig().leagueId;
    return id && !leagues.list.value.some((league) => league.id === id)
      ? id
      : "";
  },
  set(name) {
    AppConfig().leagueId = name || leagues.list.value[0]?.id;
  },
});

const savedAugments = computed(() =>
  Object.entries(price.value.savedAugments)
    .filter(([, saved]) => saved.length)
    .map(([name, saved]) => ({
      name,
      augments: saved.map((id) =>
        id ? AUGMENT_DATA_BY_AUGMENT[id]?.at(0) : undefined,
      ),
    })),
);
</script>

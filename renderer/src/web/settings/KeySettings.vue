<template>
  <p class="mb-4 text-gray-500">{{ t(":keys_help") }}</p>
  <setting-group :title="t(':keys_overlay')">
    <setting-row :label="t(':key_panel')">
      <hotkey-input v-model="app.overlayKey" required class="w-48 py-1" />
    </setting-row>
    <setting-row :label="t(':key_whispers')" :help="t(':key_whispers_help')">
      <hotkey-input v-model="whispers.hotkey" class="w-48 py-1" />
    </setting-row>
    <setting-row :label="t(':key_sheet')">
      <hotkey-input
        v-model="panel.cheatSheetKey"
        no-mod-keys
        class="w-48 py-1"
      />
    </setting-row>
    <setting-row
      v-if="app.game === 'poe2'"
      :label="t(':key_expedition')"
      :help="t(':key_expedition_help')"
    >
      <hotkey-input v-model="expedition.hotkey" class="w-48 py-1" />
    </setting-row>
    <setting-switch
      v-model="app.stashScroll"
      :label="t(':stash_scroll')"
      :help="t(':stash_scroll_help')"
    />
  </setting-group>
  <setting-group :title="t(':keys_item')" :help="t(':keys_item_help')">
    <setting-row :label="t(':key_price')" :help="t(':key_price_help')" group>
      <div class="flex" role="radiogroup" :aria-label="t(':key_hold')">
        <button
          v-for="mod in ['Ctrl', 'Alt']"
          :key="mod"
          type="button"
          role="radio"
          :aria-checked="price.hotkeyHold === mod"
          class="border px-2 py-1"
          :class="
            price.hotkeyHold === mod
              ? 'border-gold-600 bg-gold-700/40 text-gold-300'
              : 'border-gray-700 text-gray-500 hover:text-gray-100'
          "
          @click="price.hotkeyHold = mod"
        >
          {{ mod }}
        </button>
      </div>
      <span class="text-gray-500">+</span>
      <hotkey-input
        v-model="price.hotkey"
        no-mod-keys
        class="w-20 py-1"
        :aria-label="t(':key_price')"
      />
    </setting-row>
    <setting-row :label="t(':key_price_locked')">
      <hotkey-input v-model="price.hotkeyLocked" class="w-48 py-1" />
    </setting-row>
    <setting-row :label="t(':key_item_info')">
      <hotkey-input v-model="itemCheck.hotkey" class="w-48 py-1" />
    </setting-row>
    <setting-row :label="t('item.find_in_stash')">
      <hotkey-input v-model="itemCheck.stashSearchKey" class="w-48 py-1" />
    </setting-row>
    <setting-row :label="t(':key_same_price')" group>
      <select
        v-model="itemCheck.samePricedType"
        class="setting-select"
        :aria-label="t(':key_same_price')"
      >
        <option value="price">{{ t("item.price") }}</option>
        <option value="both">{{ t("item.price_and_item") }}</option>
      </select>
      <hotkey-input
        v-model="itemCheck.samePricedKey"
        class="w-48 py-1"
        :aria-label="t(':key_same_price')"
      />
    </setting-row>
  </setting-group>
  <setting-group :title="t(':keys_sites')" :help="t(':keys_sites_help')">
    <setting-row label="Wiki">
      <hotkey-input v-model="itemCheck.wikiKey" class="w-48 py-1" />
    </setting-row>
    <setting-row label="PoE2DB">
      <hotkey-input v-model="itemCheck.poedbKey" class="w-48 py-1" />
    </setting-row>
    <template v-if="app.language === 'en'">
      <setting-row label="Craft of Exile">
        <hotkey-input v-model="itemCheck.craftOfExileKey" class="w-48 py-1" />
      </setting-row>
      <setting-row label="FilterBlade" :help="t(':filterblade_help')">
        <hotkey-input v-model="itemCheck.filterBladeKey" class="w-48 py-1" />
      </setting-row>
    </template>
  </setting-group>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import { AppConfig } from "../Config";
import type { ItemCheckWidget } from "../item-check/widget";
import type {
  ExpeditionWidget,
  PanelWidget,
  PriceCheckWidget,
  WhispersWidget,
} from "../overlay/widgets";
import HotkeyInput from "./HotkeyInput.vue";
import SettingGroup from "./SettingGroup.vue";
import SettingRow from "./SettingRow.vue";
import SettingSwitch from "./SettingSwitch.vue";

const { t } = useI18nNs("options");
const app = computed(() => AppConfig());
const panel = computed(() => AppConfig<PanelWidget>("panel")!);
const whispers = computed(() => AppConfig<WhispersWidget>("whispers")!);
const expedition = computed(() => AppConfig<ExpeditionWidget>("expedition")!);
const price = computed(() => AppConfig<PriceCheckWidget>("price-check")!);
const itemCheck = computed(() => AppConfig<ItemCheckWidget>("item-check")!);
</script>

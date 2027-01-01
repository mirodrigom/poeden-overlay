<template>
  <div :class="$style.card" class="pointer-events-auto text-gray-200">
    <header class="flex items-center gap-3 border-b border-gray-700 px-3 py-2">
      <div
        v-if="item.info.icon && item.info.icon !== '%NOT_FOUND%'"
        class="flex h-10 w-10 shrink-0 items-center justify-center"
      >
        <ui-item-img :icon="item.info.icon" />
      </div>
      <div class="min-w-0 flex-1">
        <p class="font-poe-sc truncate text-base" :class="nameColor">
          {{ item.info.name }}
        </p>
        <p :class="$style.price">
          <currency-amount v-bind="main" />
          <span
            class="text-xs font-normal"
            :class="
              change === 0
                ? 'text-gray-500'
                : change > 0
                  ? 'text-green-400'
                  : 'text-red-400'
            "
            >{{ t(":week", [(change > 0 ? "+" : "") + change]) }}</span
          >
        </p>
      </div>
      <button
        class="h-8 w-8 shrink-0 self-start text-gray-500 hover:text-gray-100"
        :aria-label="t(':close')"
        @click="emit('close')"
      >
        <i class="fas fa-times"></i>
      </button>
    </header>
    <div class="flex flex-col gap-3 p-3">
      <p v-if="other" class="flex items-center gap-2">
        <span class="text-gray-500">{{ t(":also") }}</span>
        <currency-amount v-bind="other" />
      </p>
      <p v-if="stack" class="flex items-center gap-2">
        <span class="text-gray-500">{{ t(":stack", [stack.count]) }}</span>
        <currency-amount v-bind="stack.price" />
      </p>
      <div v-if="howToGet.length">
        <p class="text-gray-500">{{ t(":how_to_get") }}</p>
        <p v-for="line in howToGet" :key="line">{{ line }}</p>
      </div>
      <div class="flex items-center gap-2">
        <button class="btn py-2" @click="emit('expand')">
          {{ t(":details") }}
        </button>
        <a :href="price.url" target="_blank" class="btn py-2">poe.ninja</a>
        <span v-if="age" class="ml-auto text-xs text-gray-500">{{
          t(":updated", [age])
        }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { AppConfig } from "@/web/Config";
import { useI18nNs } from "@/web/i18n";
import { usePoeninja } from "@/web/background/Prices";
import UiItemImg from "../ui/UiItemImg.vue";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
import { inCurrencies, priceAge } from "./compact-price";
import { findHowToGet } from "./item-details";

const props = defineProps<{
  /** Of any of the two games */
  item: {
    info: { name: string; refName: string; icon: string };
    rarity?: string;
    stackSize?: { value: number };
  };
  price: {
    primaryValue: number;
    change7d: number;
    url: string;
    fetchedAt?: string | null;
  };
}>();
const emit = defineEmits<{ (e: "close" | "expand"): void }>();

const MAX_LINES = 3;

const { t } = useI18nNs("panel");
const { divineRates } = usePoeninja();

const amounts = computed(() =>
  inCurrencies(props.price.primaryValue, divineRates.value, AppConfig().game),
);
const main = computed(() => amounts.value[0]);
const other = computed(() => amounts.value[1]);
const stack = computed(() => {
  const count = props.item.stackSize?.value ?? 1;
  if (count <= 1) return null;
  const [price] = inCurrencies(
    props.price.primaryValue * count,
    divineRates.value,
    AppConfig().game,
  );
  return { count, price };
});
const age = computed(() => priceAge(props.price.fetchedAt));
const change = computed(() => Math.round(props.price.change7d));
const nameColor = computed(() =>
  props.item.rarity === "Unique" ? "text-unique" : "text-gold-300",
);

const howToGet = shallowRef<string[]>([]);
watch(
  () => props.item.info.refName,
  async (name) => {
    howToGet.value = [];
    // PoEden has these lines for the items of the second game.
    if (AppConfig().game === "poe1") return;
    const lines = await findHowToGet(name);
    if (name === props.item.info.refName) {
      howToGet.value = lines.slice(0, MAX_LINES);
    }
  },
  { immediate: true },
);
</script>

<style lang="postcss" module>
.card {
  @apply rounded-sm border border-gold-700;
  width: 22rem;
  background: rgb(18 21 24 / var(--window-alpha));
  box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 0.6);
}

.price {
  @apply flex items-center gap-2 text-lg;
}
</style>

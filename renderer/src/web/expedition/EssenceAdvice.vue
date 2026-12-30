<template>
  <section class="p-2">
    <p class="mb-1 text-xs text-orange-300">{{ t(":experimental") }}</p>
    <p
      v-if="advice.corrupting"
      class="mb-1 flex items-center justify-between gap-3 text-lg"
      :class="advice.corrupting.gain > 0 ? 'text-green-400' : 'text-red-400'"
      role="status"
    >
      {{ t(advice.corrupting.gain > 0 ? ":corrupt_yes" : ":corrupt_no") }}
    </p>
    <p v-else class="mb-1 text-gray-400" role="status">
      {{ t(isCorrupted ? ":corrupt_done" : ":corrupt_unknown") }}
    </p>

    <dl>
      <div v-for="(row, i) in rows" :key="i" :class="[$style.row, row.class]">
        <dt>{{ row.label }}</dt>
        <dd class="shrink-0 whitespace-nowrap">
          <template v-if="row.price">
            <span v-if="row.sign" class="mr-1">{{ row.sign }}</span>
            <currency-amount
              :amount="row.price.amount"
              :currency="row.price.currency"
            />
          </template>
          <span v-else class="text-gray-500">{{ t(":no_price") }}</span>
        </dd>
      </div>
    </dl>

    <p v-if="advice.corrupting" class="mt-1 text-xs text-gray-500">
      {{ t(":corrupt_note") }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ITEM_BY_REF } from "@/assets/data";
import { usePoeninja } from "@/web/background/Prices";
import { useI18nNs } from "@/web/i18n";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
import { CHANCES, type EssenceAdvice } from "./essences";
import { toCurrency } from "./remnants";

const props = defineProps<{
  advice: EssenceAdvice;
  isCorrupted: boolean;
}>();

const { t } = useI18nNs("expedition");
const { divineRates } = usePoeninja();

const DIVIDER = "mt-1 border-t border-gray-700 pt-1";

const rows = computed(() => {
  const { essences, total, corrupting, exalting } = props.advice;
  const worth = (label: string, value: number | null, style = "") => ({
    label,
    price: value === null ? null : toCurrency(value, divineRates.value),
    sign: "",
    class: style,
  });
  const change = (label: string, value: number, style = "text-gray-400") => ({
    ...worth(label, Math.abs(value), style),
    sign: value < 0 ? "−" : "+",
  });
  const withChance = (label: string, chance: number) =>
    `${label} (${Math.round(chance * 100)}%)`;

  return [
    ...essences.map(({ name, value }) =>
      worth(name ? nameOf(name) : t(":not_recognized"), value),
    ),
    ...(essences.length > 1 ? [worth(t(":total"), total, DIVIDER)] : []),
    ...(corrupting
      ? [
          change(
            withChance(t(":if_better"), corrupting.betterChance),
            corrupting.whenBetter,
            `${DIVIDER} text-green-400`,
          ),
          change(
            withChance(t(":if_worse"), 1 - corrupting.betterChance),
            corrupting.whenWorse,
            "text-red-400",
          ),
          change(t(":on_average"), corrupting.gain, ""),
          ...(corrupting.best
            ? [
                change(
                  t(":best_upgrade", [nameOf(corrupting.best.name)]),
                  corrupting.best.gain,
                  "text-gold-300",
                ),
              ]
            : []),
          change(
            withChance(t(":if_add"), CHANCES.add),
            corrupting.add,
            `${DIVIDER} text-gray-400`,
          ),
          change(
            withChance(t(":if_reroll"), CHANCES.reroll),
            corrupting.reroll,
          ),
          change(
            withChance(t(":if_upgrade"), CHANCES.upgrade),
            corrupting.upgrade,
          ),
        ]
      : []),
    ...(exalting === null ? [] : [change(t(":exalt"), exalting, DIVIDER)]),
  ];
});

function nameOf(name: string) {
  return ITEM_BY_REF("ITEM", name)?.[0].name ?? name;
}
</script>

<style lang="postcss" module>
.row {
  @apply flex items-center justify-between gap-4;
}
</style>

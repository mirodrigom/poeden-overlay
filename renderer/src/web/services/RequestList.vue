<template>
  <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
    <div class="flex flex-wrap items-center gap-4">
      <ui-toggle v-model="config.quiet" :title="t(':quiet_help')">{{
        t(":quiet")
      }}</ui-toggle>
      <ui-toggle v-model="config.sound">{{ t(":sound") }}</ui-toggle>
      <span v-if="data?.muted" class="ml-auto text-xs text-gray-400">
        {{ t(":muted", [data.muted]) }}
        <button class="btn ml-1" @click="unmute">{{ t(":unmute_all") }}</button>
      </span>
    </div>
    <p v-if="config.quiet" class="text-xs text-orange-400">
      {{ t(":quiet_help") }}
    </p>
    <p v-if="requests.error.value" class="text-red-400" role="alert">
      {{ requests.error.value }}
    </p>
    <p v-else-if="!data" class="text-gray-500">{{ t("Loading...") }}</p>

    <template v-if="data">
      <section>
        <h2 :class="[$style.title, 'font-poe-sc']">{{ t(":received") }}</h2>
        <p v-if="!data.received.length" class="text-gray-500">
          {{ t(":received_empty") }}
        </p>
        <ul class="flex flex-col gap-2">
          <li v-for="r in data.received" :key="r.id" :class="$style.card">
            <request-summary :request="r" />
            <p v-if="r.answer" class="mt-1 text-xs text-gray-400">
              {{ t(r.answer === "accepted" ? ":accepted" : ":busy") }}
            </p>
            <request-answer
              v-if="r.answer !== 'accepted'"
              :request="r"
              class="mt-2"
            />
          </li>
        </ul>
      </section>

      <section v-if="data.sent.length">
        <h2 :class="[$style.title, 'font-poe-sc']">{{ t(":sent") }}</h2>
        <ul class="flex flex-col gap-2">
          <li v-for="r in data.sent" :key="r.id" :class="$style.card">
            <p class="truncate text-gray-100">{{ r.service }}</p>
            <p class="text-xs text-gray-400">{{ t(`:state_${r.state}`) }}</p>
          </li>
        </ul>
      </section>

      <section>
        <h2 :class="[$style.title, 'font-poe-sc']">
          {{ t(":my_services") }}
          <a
            href="https://poeden.com/listings"
            target="_blank"
            class="ml-auto font-sans text-xs text-gray-400 hover:text-gray-100"
            >{{ t(":manage") }} <i class="fas fa-external-link-alt"></i
          ></a>
        </h2>
        <p v-if="!data.services.length" class="text-gray-500">
          {{ t(":my_services_empty") }}
        </p>
        <ul class="flex flex-col gap-2">
          <li v-for="s in data.services" :key="s.id" :class="$style.card">
            <div class="flex items-center gap-2">
              <span class="min-w-0 flex-1 truncate text-gray-100">{{
                s.title
              }}</span>
              <span class="shrink-0 text-xs text-gray-500">{{ s.league }}</span>
              <currency-amount
                v-if="s.price.amount"
                :amount="s.price.amount"
                :currency="s.price.currency"
                class="shrink-0"
              />
            </div>
            <p
              class="text-xs"
              :class="s.hidden ? 'text-orange-400' : 'text-gray-500'"
            >
              {{ t(s.hidden ? `:hidden_${s.hidden}` : ":visible") }}
            </p>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import { AppConfig } from "../Config";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
import UiToggle from "../ui/UiToggle.vue";
import RequestAnswer from "./RequestAnswer.vue";
import RequestSummary from "./RequestSummary.vue";
import { useServiceRequests } from "./requests";

const { t } = useI18nNs("poeden");
const requests = useServiceRequests();
const data = requests.data;
const config = computed(() => AppConfig().requests);

/** If it fails, the next update says why. */
async function unmute() {
  await requests.unmuteAll().catch(() => requests.sync());
}
</script>

<style lang="postcss" module>
.title {
  @apply mb-2 flex items-center text-base text-gold-400;
}

.card {
  @apply rounded-sm border border-gray-700 p-2;
  background: rgb(255 255 255 / 0.035);
}
</style>

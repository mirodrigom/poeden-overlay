<template>
  <widget :config="config" :removable="false" move-handles="corners">
    <div
      class="widget-default-style flex flex-col text-gray-100"
      style="width: 28rem; max-height: 36rem"
    >
      <div class="flex items-center gap-2 p-2">
        <span class="text-base">{{ t(":services") }}</span>
        <span class="truncate text-gray-500">{{ league }}</span>
        <button
          v-if="account.connected.value"
          class="btn ml-auto"
          :disabled="isLoading"
          :title="t('Refresh')"
          :aria-label="t('Refresh')"
          @click="load"
        >
          <i class="fas fa-sync-alt" :class="{ 'fa-spin': isLoading }"></i>
        </button>
      </div>

      <div v-if="account.isDisconnected.value" class="p-3 pt-0">
        <connect-poeden />
      </div>
      <template v-else>
        <div class="flex flex-wrap gap-1 px-2">
          <button
            v-for="g in groups"
            :key="g.id"
            :aria-pressed="group === g.id"
            :class="[$style.chip, { [$style.active]: group === g.id }]"
            @click="group = g.id"
          >
            {{ t(`:group_${g.id}`) }}
            <span class="text-gray-500">{{ g.count }}</span>
          </button>
        </div>
        <div class="flex gap-2 p-2">
          <input
            v-model="search"
            :placeholder="t(':search')"
            :aria-label="t(':search')"
            class="min-w-0 flex-1 rounded bg-gray-900 px-2 py-1"
          />
          <select
            v-model="sort"
            :aria-label="t(':sort')"
            class="rounded bg-gray-900 px-1"
          >
            <option value="price">{{ t(":sort_price") }}</option>
            <option value="reputation">{{ t(":sort_reputation") }}</option>
            <option value="newest">{{ t(":sort_newest") }}</option>
          </select>
        </div>

        <p v-if="error" class="px-3 pb-3 text-red-400" role="alert">
          {{ error }}
        </p>
        <p
          v-else-if="!shown.length"
          class="px-3 pb-3 text-gray-500"
          role="status"
        >
          {{ isLoading ? t("Loading...") : t(":empty") }}
        </p>
        <ul class="min-h-0 overflow-y-auto">
          <li v-for="s in shown" :key="s.id" :class="$style.row">
            <div class="min-w-0 flex-1">
              <div class="flex items-baseline gap-2">
                <span class="truncate" :title="s.title">{{ s.title }}</span>
                <span class="ml-auto shrink-0 font-bold text-yellow-200">{{
                  priceText(s)
                }}</span>
              </div>
              <p
                v-if="s.description"
                class="truncate text-xs text-gray-400"
                :title="s.description"
              >
                {{ s.description }}
              </p>
              <div class="flex gap-3 text-xs text-gray-500">
                <span v-if="s.seller.vouches"
                  >{{ t(":vouches", [s.seller.positive, s.seller.negative]) }}
                </span>
                <span v-else>{{ t(":no_vouches") }}</span>
                <span v-if="s.seller.region">{{ s.seller.region }}</span>
                <span v-if="s.mapOwner">{{ t(`:map_${s.mapOwner}`) }}</span>
              </div>
              <div v-if="contacts[s.id]" class="mt-1 text-xs">
                <p v-if="contacts[s.id].error" class="text-red-400">
                  {{ contacts[s.id].error }}
                </p>
                <template v-else>
                  <p class="select-all break-words font-sans text-gray-300">
                    {{ contacts[s.id].message }}
                  </p>
                  <p
                    v-if="contacts[s.id].characterKnown === false"
                    class="text-orange-400"
                  >
                    {{ t(":no_character") }}
                  </p>
                  <p v-if="canWrite" class="text-gray-500">
                    {{ t(":press_enter") }}
                  </p>
                </template>
              </div>
            </div>
            <button
              class="btn shrink-0 self-center"
              :disabled="contacting != null"
              @click="contact(s)"
            >
              {{
                contacting === s.id
                  ? t("Loading...")
                  : canWrite
                    ? t(":contact")
                    : t(":show_message")
              }}
            </button>
          </li>
        </ul>
        <p v-if="total > services.length" class="p-2 text-xs text-gray-500">
          {{ t(":showing", [services.length, total]) }}
        </p>
      </template>
    </div>
  </widget>
</template>

<script lang="ts">
import type { WidgetSpec, ServicesWidget } from "../overlay/interfaces";

export default {
  widget: {
    type: "services",
    instances: "single",
    initInstance: (): ServicesWidget => ({
      wmId: 0,
      wmType: "services",
      wmTitle: "{icon=fa-handshake}",
      wmWants: "hide",
      wmZorder: null,
      wmFlags: ["invisible-on-blur"],
      anchor: { pos: "tl", x: 5, y: 16 },
    }),
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, reactive, shallowRef, watch } from "vue";
import { useI18nNs } from "@/web/i18n";
import { Host } from "@/web/background/IPC";
import { useLeagues } from "@/web/background/Leagues";
import { usePoedenAccount } from "@/web/background/Poeden";
import { usePoeninja } from "@/web/background/Prices";
import type { WidgetManager } from "../overlay/interfaces";
import {
  contactSeller,
  fetchServices,
  groupOf,
  selectServices,
  type Service,
  type ServiceGroup,
  type ServiceSort,
} from "./services";
import Widget from "../overlay/Widget.vue";
import ConnectPoeden from "./ConnectPoeden.vue";

const props = defineProps<{ config: ServicesWidget }>();

const GROUPS: ServiceGroup[] = [
  "all",
  "bosses",
  "ascendancy",
  "leveling",
  "challenges",
  "other",
];
const STALE_MS = 60_000;

const wm = inject<WidgetManager>("wm")!;
const { t } = useI18nNs("poeden");
const account = usePoedenAccount();
const { selectedId: league } = useLeagues();
const { divineRates, queuePricesFetch } = usePoeninja();

/** In a normal browser tab there is no game chat to write in. */
const canWrite = Host.isElectron;

const services = shallowRef<Service[]>([]);
const total = shallowRef(0);
const isLoading = shallowRef(false);
const error = shallowRef("");
const group = shallowRef<ServiceGroup>("all");
const search = shallowRef("");
const sort = shallowRef<ServiceSort>("price");
const contacting = shallowRef<string | null>(null);
const contacts = reactive<
  Record<string, { message?: string; characterKnown?: boolean; error?: string }>
>({});
let loadedAt = 0;
let loadId = 0;

const groups = computed(() =>
  GROUPS.map((id) => ({
    id,
    count:
      id === "all"
        ? services.value.length
        : services.value.filter((s) => groupOf(s) === id).length,
  })).filter((g) => g.id === "all" || g.id === group.value || g.count > 0),
);
const shown = computed(() =>
  selectServices(services.value, {
    group: group.value,
    search: search.value,
    sort: sort.value,
    rates: divineRates.value,
  }),
);

async function load() {
  if (!league.value || !account.connected.value) return;
  const id = ++loadId;
  isLoading.value = true;
  error.value = "";
  try {
    const res = await fetchServices(league.value);
    if (id !== loadId) return;
    services.value = res.services;
    total.value = res.total;
    loadedAt = Date.now();
  } catch (e) {
    if (id === loadId) error.value = (e as Error).message;
  } finally {
    if (id === loadId) isLoading.value = false;
  }
}

watch([league, account.connected], () => {
  ++loadId;
  isLoading.value = false;
  services.value = [];
  total.value = 0;
  loadedAt = 0;
  if (props.config.wmWants === "show") load();
});
watch(
  () => props.config.wmWants === "show" && wm.active.value,
  (isOpen) => {
    if (!isOpen) return;
    queuePricesFetch();
    if (Date.now() - loadedAt > STALE_MS) load();
  },
  { immediate: true },
);

/** One click writes one message, and the player is who sends it. */
async function contact(service: Service) {
  const known = contacts[service.id]?.message;
  if (known) {
    write(known);
    return;
  }
  contacting.value = service.id;
  try {
    const res = await contactSeller(service.id);
    contacts[service.id] = res;
    // If the player went back to the game meanwhile, do not type over it.
    if (wm.active.value && props.config.wmWants === "show") write(res.message);
  } catch (e) {
    contacts[service.id] = { error: (e as Error).message };
  } finally {
    contacting.value = null;
  }
}

function write(text: string) {
  if (!canWrite) return;
  Host.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action: "write-whisper", text },
  });
}

function priceText({ price }: Service) {
  if (price.amount == null) return t(":ask_price");
  if (price.amount === 0) return t(":free");
  return `${Number(price.amount.toFixed(2))} ${t(`:${price.currency}`)}`;
}
</script>

<style lang="postcss" module>
.chip {
  @apply rounded bg-gray-800 px-2 py-1 leading-none text-gray-400;

  &:hover {
    @apply bg-gray-700;
  }

  &.active {
    @apply bg-gray-700 text-gray-100;
  }
}

.row {
  @apply flex gap-2 border-t border-gray-800 px-2 py-2;
}
</style>

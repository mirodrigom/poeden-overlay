<template>
  <div class="flex h-full flex-col gap-3">
    <connect-poeden v-if="account.isDisconnected.value" class="max-w-xl" />
    <template v-else>
      <div class="flex flex-wrap items-end border-b border-gray-700">
        <button
          v-for="g in groups"
          :key="g.id"
          :aria-pressed="tab === g.id"
          :class="[$style.tab, { [$style.active]: tab === g.id }]"
          :title="g.id === 'popular' ? t(':popular_help') : undefined"
          @click="chosenTab = g.id"
        >
          <i
            v-if="g.id === 'popular'"
            class="fas fa-fire h-6 w-6 text-center text-lg leading-6 text-orange-500"
          ></i>
          <img
            v-else
            :src="GROUP_ICONS[g.id]"
            alt=""
            class="h-6 w-6 object-contain"
          />
          {{ t(`:group_${g.id}`) }}
          <span class="text-gray-500">{{ g.count }}</span>
        </button>
      </div>
      <div class="flex gap-2">
        <input
          v-model="search"
          :placeholder="t(':search')"
          :aria-label="t(':search')"
          class="min-w-0 flex-1 rounded-sm border border-gray-700 bg-gray-900 px-2 py-1"
        />
        <select
          v-model="sort"
          :aria-label="t(':sort')"
          class="rounded-sm border border-gray-700 bg-gray-900 px-1"
        >
          <option value="price">{{ t(":sort_price") }}</option>
          <option value="reputation">{{ t(":sort_reputation") }}</option>
          <option value="newest">{{ t(":sort_newest") }}</option>
        </select>
        <button
          class="btn"
          :disabled="isLoading"
          :title="t('Refresh')"
          :aria-label="t('Refresh')"
          @click="load"
        >
          <i class="fas fa-sync-alt" :class="{ 'fa-spin': isLoading }"></i>
        </button>
      </div>

      <p v-if="error" class="text-red-400" role="alert">{{ error }}</p>
      <p v-else-if="!shown.length" class="text-gray-500" role="status">
        {{ isLoading ? t("Loading...") : t(":empty") }}
      </p>
      <div class="min-h-0 flex-1 overflow-y-auto pr-1">
        <section v-for="section in sections" :key="section.id" class="mb-4">
          <h2
            v-if="section.id !== 'popular'"
            class="mb-2 flex items-center gap-2"
          >
            <img :src="section.icon" alt="" class="h-7 w-7 object-contain" />
            <span class="font-poe-sc text-base text-gold-400">{{
              t(`:section_${section.id}`)
            }}</span>
            <a
              v-if="section.url"
              :href="section.url"
              target="_blank"
              class="ml-auto text-xs text-gray-400 hover:text-gray-100"
              >{{ t(":see_on_site") }} <i class="fas fa-external-link-alt"></i
            ></a>
          </h2>
          <ul class="flex flex-col gap-1">
            <li
              v-for="type in section.types"
              :key="type.title"
              :class="$style.type"
            >
              <button
                class="flex w-full items-center gap-3 px-2 py-1.5 text-left"
                :aria-expanded="isOpen(type)"
                @click="toggle(type)"
              >
                <service-icon :icons="lookOf(type.services[0]).icons" />
                <span class="min-w-0 flex-1 truncate text-gray-100">{{
                  type.title
                }}</span>
                <span
                  v-if="popularTitles.has(type.title)"
                  class="shrink-0 text-orange-400"
                  :title="t(':contacts', [type.contacts])"
                  ><i class="fas fa-fire"></i> {{ type.contacts }}</span
                >
                <span class="w-24 shrink-0 text-right text-gray-500">{{
                  t(type.services.length === 1 ? ":one_offer" : ":offers", [
                    type.services.length,
                  ])
                }}</span>
                <span class="flex w-32 shrink-0 items-center justify-end gap-1">
                  <template v-if="cheapest(type).amount">
                    <span
                      v-if="type.services.length > 1"
                      class="text-gray-500"
                      >{{ t(":from") }}</span
                    >
                    <currency-amount
                      :amount="cheapest(type).amount!"
                      :currency="cheapest(type).currency"
                    />
                  </template>
                  <span v-else class="font-semibold text-gold-400">{{
                    t(cheapest(type).amount === 0 ? ":free" : ":ask_price")
                  }}</span>
                </span>
                <i
                  class="fas fa-chevron-down w-4 shrink-0 text-xs text-gray-500"
                  :class="{ 'fa-rotate-180': isOpen(type) }"
                ></i>
              </button>
              <ul
                v-if="isOpen(type)"
                class="grid grid-cols-2 items-start gap-2 p-2 pt-0"
              >
                <li v-for="s in type.services" :key="s.id" :class="$style.card">
                  <div class="flex items-center gap-2">
                    <p
                      class="min-w-0 flex-1 truncate text-xs text-gray-400"
                      :title="reputation(s)"
                    >
                      {{ reputation(s) }}
                    </p>
                    <currency-amount
                      v-if="s.price.amount"
                      :amount="s.price.amount"
                      :currency="s.price.currency"
                      class="shrink-0"
                    />
                    <span v-else class="shrink-0 font-semibold text-gold-400">{{
                      t(s.price.amount === 0 ? ":free" : ":ask_price")
                    }}</span>
                    <button
                      class="btn shrink-0 py-2"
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
                  </div>
                  <p
                    v-if="s.description"
                    class="mt-1 truncate text-xs text-gray-400"
                    :title="s.description"
                  >
                    {{ s.description }}
                  </p>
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
                </li>
              </ul>
            </li>
          </ul>
        </section>
      </div>
      <p v-if="total > services.length" class="text-xs text-gray-500">
        {{ t(":showing", [services.length, total]) }}
      </p>
    </template>
  </div>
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
import { AppConfig } from "../Config";
import type { WidgetManager } from "../overlay/interfaces";
import {
  byType,
  contactSeller,
  fetchServices,
  groupOf,
  popularTypes,
  selectServices,
  type Service,
  type ServiceGroup,
  type ServiceSort,
  type ServiceType,
} from "./services";
import { bySection, lookOf } from "./catalog";
import ServiceIcon from "./ServiceIcon.vue";
import CurrencyAmount from "../ui/CurrencyAmount.vue";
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
const GROUP_ICONS: Record<ServiceGroup, string> = {
  all: "/images/services/atlas.webp",
  bosses: "/images/services/pinnacle-boss.webp",
  ascendancy: "/images/services/victorious-fate.webp",
  leveling: "/images/services/experience.webp",
  challenges: "/images/services/challenge-totem.webp",
  other: "/images/panel/nav-trade.webp",
};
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
/** Until the player chooses, the most searched if there are any */
const chosenTab = shallowRef<ServiceGroup | "popular" | null>(null);
const search = shallowRef("");
const sort = shallowRef<ServiceSort>("price");
const contacting = shallowRef<string | null>(null);
const contacts = reactive<
  Record<string, { message?: string; characterKnown?: boolean; error?: string }>
>({});
let loadedAt = 0;
let loadId = 0;

const popular = computed(() => popularTypes(byType(services.value)));
const popularTitles = computed(
  () => new Set(popular.value.map(({ title }) => title)),
);
const tab = computed(() => {
  const chosen = chosenTab.value ?? "popular";
  return chosen === "popular" && !popular.value.length ? "all" : chosen;
});

const groups = computed(() => [
  ...(popular.value.length
    ? [{ id: "popular" as const, count: popular.value.length }]
    : []),
  ...GROUPS.map((id) => ({
    id,
    count: byType(
      id === "all"
        ? services.value
        : services.value.filter((s) => groupOf(s) === id),
    ).length,
  })).filter((g) => g.id === "all" || g.id === tab.value || g.count > 0),
]);
const shown = computed(() => {
  const isPopular = tab.value === "popular";
  const selected = selectServices(services.value, {
    group: tab.value === "popular" ? "all" : tab.value,
    search: search.value,
    sort: sort.value,
    rates: divineRates.value,
  });
  return isPopular
    ? selected.filter(({ title }) => popularTitles.value.has(title))
    : selected;
});
const sections = computed(() =>
  tab.value === "popular"
    ? [
        {
          id: "popular",
          icon: "",
          url: null,
          types: popularTypes(byType(shown.value)),
        },
      ]
    : bySection(shown.value).map(({ services, ...section }) => ({
        ...section,
        types: byType(services),
      })),
);

const openTitle = shallowRef<string | null>(null);
/** Searching opens what it finds. */
const isOpen = ({ title }: ServiceType) =>
  openTitle.value === title || search.value.trim() !== "";
function toggle({ title }: ServiceType) {
  openTitle.value = openTitle.value === title ? null : title;
}

function cheapest({ services }: ServiceType) {
  const [first] = selectServices(services, {
    group: "all",
    search: "",
    sort: "price",
    rates: divineRates.value,
  });
  return first.price;
}

async function load() {
  if (!league.value || !account.connected.value) return;
  const id = ++loadId;
  isLoading.value = true;
  error.value = "";
  try {
    const res = await fetchServices(AppConfig().game, league.value);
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

// Both games have a "Standard".
watch([() => AppConfig().game, league, account.connected], () => {
  ++loadId;
  isLoading.value = false;
  services.value = [];
  total.value = 0;
  loadedAt = 0;
  if (props.config.wmWants === "show") load();
});
watch(
  [() => props.config.wmWants === "show", wm.active],
  ([isShown, isActive], [, wasActive]) => {
    if (!isShown || !isActive) return;
    queuePricesFetch();
    // Opening the panel here always asks again; coming from another tab, not.
    const isStale = Date.now() - loadedAt > STALE_MS;
    if (isStale || (!wasActive && !isLoading.value)) load();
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

function reputation({ seller, mapOwner }: Service) {
  return [
    seller.vouches
      ? t(":vouches", [seller.positive, seller.negative])
      : t(":no_vouches"),
    seller.region,
    mapOwner && t(`:map_${mapOwner}`),
  ]
    .filter(Boolean)
    .join(", ");
}
</script>

<style lang="postcss" module>
.tab {
  @apply -mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-2 pb-2 text-gray-400;

  &:hover {
    @apply text-gray-100;
  }

  &.active {
    @apply border-gold-400 text-gold-400;
  }
}

.type {
  @apply rounded-sm border border-gray-700;
  background: rgb(255 255 255 / 0.035);

  & > button:hover {
    background: rgb(255 255 255 / 0.05);
  }
}

.card {
  @apply rounded-sm border border-gray-700 p-2;
  background: rgb(255 255 255 / 0.035);
}
</style>

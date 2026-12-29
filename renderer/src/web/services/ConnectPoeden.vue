<template>
  <div v-if="account.connected.value">
    <div class="flex items-center gap-2">
      <i class="fas fa-check text-green-500"></i>
      <span>{{ t(":connected") }}</span>
      <button class="btn ml-auto" :disabled="isBusy" @click="disconnect">
        {{ t(":disconnect") }}
      </button>
    </div>
    <p v-if="!account.isKeySaved.value" class="mt-2 text-orange-400">
      {{ t(":key_not_saved") }}
    </p>
  </div>
  <form v-else @submit.prevent="connect">
    <p class="mb-2">{{ t(":connect_help") }}</p>
    <a class="border-b" href="https://poeden.com/settings" target="_blank">{{
      t(":get_key")
    }}</a>
    <div class="mt-3 flex gap-2">
      <input
        v-model="key"
        type="password"
        autocomplete="off"
        spellcheck="false"
        placeholder="poeden_…"
        :aria-label="t(':key')"
        class="font-poe min-w-0 flex-1 rounded bg-gray-900 px-2 py-1"
      />
      <button class="btn" :disabled="!key.trim() || isBusy">
        {{ t(":connect") }}
      </button>
    </div>
  </form>
  <p v-if="error" class="mt-2 text-red-400" role="alert">{{ error }}</p>
</template>

<script setup lang="ts">
import { shallowRef } from "vue";
import { useI18nNs } from "@/web/i18n";
import { usePoedenAccount } from "@/web/background/Poeden";

const { t } = useI18nNs("poeden");
const account = usePoedenAccount();

const key = shallowRef("");
const isBusy = shallowRef(false);
const error = shallowRef("");

async function run(action: () => Promise<void>) {
  isBusy.value = true;
  error.value = "";
  try {
    await action();
    key.value = "";
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    isBusy.value = false;
  }
}

const connect = async () =>
  await run(async () => await account.connect(key.value.trim()));
const disconnect = async () => await run(account.disconnect);
</script>

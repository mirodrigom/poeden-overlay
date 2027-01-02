<template>
  <div>
    <div class="flex flex-wrap gap-2">
      <button class="btn" :disabled="isBusy" @click="send('accepted')">
        <i class="fas fa-check text-green-500"></i>
        {{ t(request.buyer.character ? ":accept" : ":accept_only") }}
      </button>
      <button class="btn" :disabled="isBusy" @click="send('busy')">
        {{ t(":busy") }}
      </button>
      <button
        class="btn"
        :disabled="isBusy"
        :title="t(':mute_help')"
        @click="send('mute')"
      >
        <i class="fas fa-bell-slash"></i> {{ t(":mute") }}
      </button>
    </div>
    <p v-if="!request.buyer.character" class="mt-1 text-xs text-orange-400">
      {{ t(":buyer_no_character") }}
    </p>
    <p v-if="error" class="mt-1 text-xs text-red-400" role="alert">
      {{ error }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from "vue";
import { useI18nNs } from "@/web/i18n";
import { useServiceRequests, type ReceivedRequest } from "./requests";

const props = defineProps<{ request: ReceivedRequest }>();

const { t } = useI18nNs("poeden");
const requests = useServiceRequests();
const isBusy = shallowRef(false);
const error = shallowRef("");

async function send(answer: "accepted" | "busy" | "mute") {
  isBusy.value = true;
  error.value = "";
  try {
    await requests.answer(props.request, answer);
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    isBusy.value = false;
  }
}
</script>

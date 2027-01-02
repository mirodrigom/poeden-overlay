<template>
  <form class="mt-2 flex flex-col gap-2" @submit.prevent="send">
    <label class="text-xs text-gray-400">
      {{ t(":report_reason") }}
      <select
        v-model="reason"
        class="mt-1 w-full rounded-sm border border-gray-700 bg-gray-900 px-2 py-1 text-gray-200"
      >
        <option v-for="id in REPORT_REASONS" :key="id" :value="id">
          {{ t(`:report_${id}`) }}
        </option>
      </select>
    </label>
    <textarea
      v-model="details"
      rows="2"
      maxlength="1000"
      class="rounded-sm border border-gray-700 bg-gray-900 px-2 py-1 text-gray-200"
      :placeholder="t(':report_details')"
      :aria-label="t(':report_details')"
    ></textarea>
    <p v-if="error" class="text-xs text-red-400" role="alert">{{ error }}</p>
    <div class="flex gap-1">
      <button class="btn" type="submit" :disabled="isSending">
        {{ t(":report_send") }}
      </button>
      <button class="btn" type="button" @click="emit('close')">
        {{ t(":report_cancel") }}
      </button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { shallowRef } from "vue";
import { useI18nNs } from "@/web/i18n";
import { REPORT_REASONS, useWhispers, type ReportReason } from "./whispers";

const props = defineProps<{ id: string }>();
const emit = defineEmits<{ (e: "close" | "sent"): void }>();

const { t } = useI18nNs("poeden");
const whispers = useWhispers();
const reason = shallowRef<ReportReason>("scam");
const details = shallowRef("");
const isSending = shallowRef(false);
const error = shallowRef("");

async function send() {
  isSending.value = true;
  error.value = "";
  try {
    await whispers.report(props.id, reason.value, details.value);
    emit("sent");
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    isSending.value = false;
  }
}
</script>

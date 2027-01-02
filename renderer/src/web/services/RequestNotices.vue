<template>
  <div v-if="requests.hasNotices.value" :class="$style.wrapper" role="status">
    <div
      v-for="request in requests.notices.value"
      :key="request.id"
      :class="$style.notice"
    >
      <div class="mb-1 flex items-center gap-2 text-xs text-gold-400">
        <i class="fas fa-bell"></i>
        <span class="flex-1">{{ t(":notice_title") }}</span>
        <button
          v-if="active"
          :title="t('Close')"
          :aria-label="t('Close')"
          class="px-1 text-gray-400 hover:text-gray-100"
          @click="requests.close(request.id)"
        >
          <i class="fas fa-times"></i>
        </button>
        <!-- While playing, the clicks go to the game. -->
        <span v-else class="text-gray-400">{{
          t(":notice_answer", [overlayKey])
        }}</span>
      </div>
      <request-summary :request="request" />
      <request-answer v-if="active" :request="request" class="mt-2" />
    </div>
    <p
      v-for="reply in requests.replies.value"
      :key="reply.id"
      :class="$style.notice"
    >
      <i
        class="fas"
        :class="
          reply.state === 'accepted'
            ? 'fa-check text-green-500'
            : 'fa-clock text-orange-400'
        "
      ></i>
      {{ t(`:${reply.state}_by`, [reply.service]) }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18nNs } from "@/web/i18n";
import { AppConfig } from "../Config";
import RequestAnswer from "./RequestAnswer.vue";
import RequestSummary from "./RequestSummary.vue";
import { useServiceRequests } from "./requests";

defineProps<{ active: boolean }>();

const { t } = useI18nNs("poeden");
const requests = useServiceRequests();
const overlayKey = computed(() => AppConfig().overlayKey);
</script>

<style lang="postcss" module>
.wrapper {
  @apply pointer-events-none absolute inset-x-0 mx-auto flex flex-col gap-2;
  top: 1.5rem;
  width: 24rem;
  z-index: 997;
}

.notice {
  @apply pointer-events-auto rounded-sm border border-gold-700 p-3 text-sm text-gray-300;
  background: rgb(17 17 17 / 0.95);
}
</style>

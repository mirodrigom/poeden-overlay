<template>
  <div class="max-w-md p-4">
    <connect-poeden />
    <p class="mt-6 text-gray-500">{{ t(":privacy") }}</p>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { useI18nNs } from "@/web/i18n";
import ConnectPoeden from "./ConnectPoeden.vue";

export default defineComponent({
  name: "poeden.name",
  inheritAttrs: false,
  components: { ConnectPoeden },
  setup() {
    const { t } = useI18nNs("poeden");
    return { t };
  },
});
</script>

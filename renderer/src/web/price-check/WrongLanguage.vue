<template>
  <ui-error-box class="m-4">
    <template #name>{{
      target
        ? t("item.wrong_language")
        : t("item.wrong_language_unsupported", [gameName])
    }}</template>
    <p v-if="target">
      {{ t("item.wrong_language_help", [gameName, overlayName]) }}
    </p>
    <p v-else>
      {{ t("item.wrong_language_unsupported_help", [supportedNames]) }}
    </p>
    <!-- Without the key, the window closes before the mouse gets here. -->
    <p v-if="target && holdKey" class="text-gray-400">
      {{ t("item.wrong_language_hold", [holdKey]) }}
    </p>
    <template v-if="target" #actions>
      <button class="btn" :disabled="isSwitching" @click="useGameLanguage">
        {{
          isSwitching
            ? t("please_wait")
            : t("item.wrong_language_switch", [gameName])
        }}
      </button>
    </template>
  </ui-error-box>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { dataLanguage } from "@/poe1/languages";
import { AppConfig } from "@/web/Config";
import { LANGUAGES, switchLanguage, type Language } from "@/web/language";
import UiErrorBox from "@/web/ui/UiErrorBox.vue";

const props = defineProps<{
  /** The one of the item */
  language: string;
  /** To reach the button, while the window follows the mouse */
  holdKey?: string;
}>();
const emit = defineEmits<{ (e: "switched"): void }>();

const { t } = useI18n();
const isSwitching = shallowRef(false);

const supported = computed(() =>
  (Object.keys(LANGUAGES) as Language[]).filter(
    (lang) => AppConfig().game !== "poe1" || dataLanguage(lang) === lang,
  ),
);
const target = computed(() =>
  supported.value.find((lang) => lang === props.language),
);
const supportedNames = computed(() =>
  supported.value.map((lang) => LANGUAGES[lang]).join(", "),
);
// The game also exists in Simplified Chinese, which the overlay does not have.
const gameName = computed(
  () => LANGUAGES[props.language as Language] ?? "简体中文",
);
const overlayName = computed(() => LANGUAGES[AppConfig().language]);

async function useGameLanguage() {
  if (!target.value) return;
  isSwitching.value = true;
  try {
    await switchLanguage(target.value);
    emit("switched");
  } finally {
    isSwitching.value = false;
  }
}
</script>

<template>
  <div class="mb-6 flex items-center gap-4">
    <img src="/images/poeden.png" alt="PoEden" class="h-14 w-auto" />
    <div>
      <p class="text-base text-gray-100">PoEden Overlay</p>
      <p class="text-gray-500">{{ t("app.version", [Host.version.value]) }}</p>
    </div>
    <button v-if="Host.isElectron" class="btn ml-auto" @click="act('quit')">
      {{ t("app.quit") }}
    </button>
  </div>
  <setting-group :title="t('options.updates')">
    <setting-row :label="update.title" :help="update.detail" group>
      <button v-if="update.action" class="btn" @click="update.action.run">
        {{ update.action.text }}
      </button>
    </setting-row>
  </setting-group>
  <setting-group :title="t('options.about')">
    <p>
      <a class="border-b" href="https://poeden.com/overlay" target="_blank"
        >poeden.com/overlay</a
      >
    </p>
    <p class="mt-3 text-gray-500">{{ t("poeden.based_on") }}</p>
    <p class="mt-1 text-gray-500">{{ t("poeden.not_affiliated") }}</p>
  </setting-group>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { DateTime } from "luxon";
import { Host } from "@/web/background/IPC";
import SettingGroup from "./SettingGroup.vue";
import SettingRow from "./SettingRow.vue";

const { t } = useI18n();

function act(action: "check-for-update" | "update-and-restart" | "quit") {
  Host.sendEvent({
    name: "CLIENT->MAIN::user-action",
    payload: { action },
  });
}

const check = () => ({
  text: t("updates.check_now"),
  run: () => act("check-for-update"),
});
const install = (text: string) => ({
  text,
  run: () => act("update-and-restart"),
});
const download = () => ({
  text: t("updates.downloads_page"),
  run: () => {
    window.open("https://github.com/mirodrigom/poeden-overlay/releases/latest");
  },
});

const update = computed(() => {
  const info = Host.updateInfo.value;
  switch (info.state) {
    case "initial":
      return { title: t("updates.never_checked"), action: check() };
    case "checking-for-update":
      return { title: t("updates.checking") };
    case "update-not-available":
      return {
        title: t("updates.latest"),
        detail: t("updates.last_checked", [
          DateTime.fromMillis(info.checkedAt).toRelative() ?? "",
        ]),
        action: check(),
      };
    case "error":
      return { title: t("updates.error"), action: download() };
    case "update-available":
      return {
        title: t("updates.available", [info.version]),
        detail: info.canInstall ? t("updates.restarts") : undefined,
        action: install(
          t(info.canInstall ? "updates.update_now" : "updates.downloads_page"),
        ),
      };
    case "downloading":
      return {
        title: t("updates.progress", [info.version, info.percent]),
        detail: t("updates.restarts"),
      };
    case "update-failed":
      return {
        title: t("updates.failed", [info.version]),
        action: install(t("updates.retry")),
      };
  }
});
</script>

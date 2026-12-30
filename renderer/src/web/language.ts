import { nextTick, watch } from "vue";
import * as Data from "@/assets/data";
import { AppConfig, pushHostConfig, type Config } from "./Config";
import * as I18n from "./i18n";

export type Language = Config["language"];

export const LANGUAGES: Record<Language, string> = {
  "en": "English",
  "ru": "Русский",
  "cmn-Hant": "正體中文",
  "ko": "한국어",
  "ja": "日本語",
  "de": "Deutsch",
  "es": "Español",
  "pt": "Português (Brasil)",
  "fr": "Français",
  "th": "ภาษาไทย",
};

let loading: Promise<void> = Promise.resolve();

async function load(lang: Language) {
  await Data.loadForLang(lang);
  await I18n.loadLang(lang);
}

/** Loads the texts and the item data every time the language changes. */
export function watchLanguage() {
  watch(
    () => AppConfig().language,
    (lang) => {
      loading = load(lang);
    },
  );
}

export function setLanguage(lang: Language) {
  const config = AppConfig();
  config.language = lang;
  if (lang !== "cmn-Hant") config.realm = "pc-ggg";
}

/** Ends when items can already be read in that language. */
export async function switchLanguage(lang: Language) {
  // After a failed load it is already the chosen one, and nothing else retries.
  if (AppConfig().language === lang) loading = load(lang);
  setLanguage(lang);
  pushHostConfig();
  // Until then, the watcher has not started to load it.
  await nextTick();
  await loading;
}

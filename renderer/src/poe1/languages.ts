/** The languages that the item data of Path of Exile 1 has */
const LANGUAGES = ["en", "ru", "ko", "cmn-Hant"];

export function dataLanguage(language: string): string {
  return LANGUAGES.includes(language) ? language : "en";
}

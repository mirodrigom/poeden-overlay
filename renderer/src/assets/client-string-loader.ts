import { TranslationDict } from "./data/interfaces";

/** Each game has its own keys. */
export async function loadClientStrings<T = TranslationDict>(
  lang: string,
): Promise<T> {
  return (
    await import(
      /* @vite-ignore */ `${import.meta.env.BASE_URL}data/${lang}/client_strings.js`
    )
  ).default;
}

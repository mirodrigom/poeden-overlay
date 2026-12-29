import { useI18n as useAppI18n } from "vue-i18n";

/**
 * The same words can mean something else in each game: "Critical Strike" here
 * is "Critical Hit" in the other. Those of `poe1` in app_i18n.json go first.
 */
export function useI18n() {
  const { t, te, locale } = useAppI18n();
  return {
    t(key: string, args: unknown[] = []): string {
      const own = `poe1.${key}`;
      return te(own, locale.value) || te(own, "en")
        ? t(own, args)
        : t(key, args);
    },
  };
}

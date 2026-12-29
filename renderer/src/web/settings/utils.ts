import { computed } from "vue";

export function configModelValue<
  ObjectT extends object,
  KeyT extends keyof ObjectT,
>(getObj: () => ObjectT, key: KeyT) {
  return computed<ObjectT[KeyT]>({
    get() {
      return getObj()[key];
    },
    set(value) {
      getObj()[key] = value;
    },
  });
}

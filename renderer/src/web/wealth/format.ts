import { AppConfig } from "../Config";

/** In divines */
export function amount(divines: number): string {
  const size = Math.abs(divines);
  const decimals = size >= 100 ? 0 : size >= 1 ? 1 : 2;
  return divines.toLocaleString("en", { maximumFractionDigits: decimals });
}

/** With its sign, or "0" if the change is too small to see */
export function change(divines: number): string {
  const text = amount(divines);
  if (text === "0" || text === "-0") return "0";
  return divines > 0 ? `+${text}` : text;
}

export const when = (at: number) =>
  new Date(at).toLocaleString(AppConfig().language, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

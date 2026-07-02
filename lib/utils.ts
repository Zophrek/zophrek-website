import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge conditional class names, resolving Tailwind conflicts. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format a worker rate for display, e.g. "$12/hr" or "$800/mo". */
export function formatRate(rateType: "hourly" | "monthly", amount: number | null): string {
  if (amount == null) return "Rate on request";
  return rateType === "hourly" ? `$${amount}/hr` : `$${amount}/mo`;
}

/** Slugify a name into a URL-safe worker slug. */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

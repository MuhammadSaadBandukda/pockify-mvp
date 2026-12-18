import { BANNED_PRODUCT_KEYWORDS } from "@/lib/constants";

/**
 * Checks product title, description, and search tags against Pockify's
 * automated banned-keyword list (FR-MVP-04).
 * Returns the first matched banned keyword, or null if clean.
 */
export function findBannedKeyword(fields: {
  title: string;
  description: string;
  searchTags?: string[];
}): string | null {
  const haystack = [
    fields.title,
    fields.description,
    ...(fields.searchTags ?? []),
  ]
    .join(" ")
    .toLowerCase();

  for (const keyword of BANNED_PRODUCT_KEYWORDS) {
    if (haystack.includes(keyword.toLowerCase())) {
      return keyword;
    }
  }
  return null;
}

/**
 * Converts a display title into a clean URL-safe lowercase slug.
 */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

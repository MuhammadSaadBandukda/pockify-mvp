/**
 * Prevents open redirects on `/auth/sign-in?next=...`.
 * Allows only relative in-app paths starting with a single `/`.
 */
export function sanitizeRelativeNextPath(
  rawNext: string | null | undefined
): string {
  if (!rawNext) return "/dashboard";
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/dashboard";
  }
  return trimmed;
}

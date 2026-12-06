export const ASHOKA_EMAIL_DOMAIN = "ashoka.edu.in";

/**
 * Ashoka addresses in the wild look like:
 *   firstname.lastname_ug2024@ashoka.edu.in   (students)
 *   firstname.lastname_pg2024@ashoka.edu.in   (postgraduate students)
 *   firstname.lastname@ashoka.edu.in          (staff/faculty)
 *
 * Roles are deliberately NOT inferred from the local part. The address is
 * only validated against the institutional domain; the role comes from the
 * database.
 */
export function isAshokaEmail(email: string): boolean {
  const value = email.trim().toLowerCase();
  const suffix = `@${ASHOKA_EMAIL_DOMAIN}`;
  if (!value.endsWith(suffix)) return false;
  const local = value.slice(0, -suffix.length);
  return /^[a-z0-9](?:[a-z0-9._+-]*[a-z0-9])?$/.test(local);
}

export function displayNameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? email;
  const withoutBatch = local.replace(/_(?:ug|pg|phd|staff|faculty)\d{2,4}$/i, "");
  return withoutBatch
    .split(/[._+-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

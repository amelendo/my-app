// Exclusions des itinéraires non pédestres : escalade, via ferrata, canyoning.
const CLIMBING_NAME_PATTERN =
  /\b(escalade|escalading|climbing|via[\s-]*ferrata|ferrata|canyoning|klettersteig|bouldering)\b/i;

const CLIMBING_VALUES = new Set([
  "climbing",
  "via_ferrata",
  "ferrata",
  "canyoning",
  "escalade",
]);

function tagString(tags: Record<string, unknown>, key: string): string {
  const value = tags[key];
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** Vrai pour un itinéraire d'escalade ou apparenté (nom ou tags). */
export function isClimbingRoute(
  name?: string,
  tags: Record<string, unknown> = {}
): boolean {
  if (name && CLIMBING_NAME_PATTERN.test(name)) return true;
  const tagName = tagString(tags, "name");
  if (tagName && CLIMBING_NAME_PATTERN.test(tagName)) return true;
  const nature = tagString(tags, "nature");
  if (nature && CLIMBING_NAME_PATTERN.test(nature)) return true;
  for (const key of ["route", "sport", "climbing", "via_ferrata"]) {
    const value = tagString(tags, key);
    if (value && CLIMBING_VALUES.has(value)) return true;
  }
  const climbing = tagString(tags, "climbing");
  if (climbing && climbing !== "no") return true;
  return false;
}

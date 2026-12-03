export const ACTIVE_REGIONS = ["asia", "america", "europe"];

const ACTIVE_REGION_SET = new Set(ACTIVE_REGIONS);

/**
 * Normalize a region key against active regions.
 * Returns null for "all", empty values, or unrecognized regions.
 * @param {string | null | undefined} region
 * @returns {string | null}
 */
export function normalizeRegionKey(region) {
  if (!region || typeof region !== "string") return null;
  const key = region.trim().toLowerCase();
  if (!key || key === "all") return null;
  return ACTIVE_REGION_SET.has(key) ? key : null;
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * Compute milliseconds until the next hourly refresh target (top of hour + delay + jitter).
 * If the current time is still before this hour's target window (e.g. :00:05 when target is :00:35),
 * schedules for the current hour's target; otherwise schedules for the next hour.
 */
export function computeNextHourlyDelayMs(
  nowMs = Date.now(),
  { delaySeconds = 35, jitterSeconds = 5, randomFn = Math.random } = {},
) {
  const extraSeconds =
    delaySeconds + Math.floor(Math.max(0, jitterSeconds) * randomFn());
  const offsetMs = extraSeconds * 1000;
  const hourStartMs = Math.floor(nowMs / HOUR_MS) * HOUR_MS;
  let targetMs = hourStartMs + offsetMs;
  if (targetMs <= nowMs + 1000) {
    targetMs = hourStartMs + HOUR_MS + offsetMs;
  }
  return Math.max(1000, targetMs - nowMs);
}

/**
 * Canonical string fingerprint for a region's commission summary.
 */
export function getRegionSummaryFingerprint(summary) {
  if (!Array.isArray(summary)) return null;
  return JSON.stringify(
    summary.map((entry) => ({
      label: entry.label,
      missions: Array.isArray(entry.missions) ? entry.missions : [],
    })),
  );
}

/**
 * Return region keys whose fetched summary matches the previous hour's summary
 * (indicating the upstream API cache may not have rotated yet).
 */
export function findStaleRegions(currentSummaries, previousSummaries) {
  if (!previousSummaries) return [];
  const stale = [];
  for (const [region, data] of Object.entries(currentSummaries || {})) {
    if (!data?.summary) continue;
    const prev = previousSummaries[region]?.summary;
    if (!prev) continue;
    if (getRegionSummaryFingerprint(data.summary) === getRegionSummaryFingerprint(prev)) {
      stale.push(region);
    }
  }
  return stale;
}

export function eventTime(entry) {
  const event = Date.parse(entry.eventTime || entry.observedAt);
  const offset = Number.isFinite(entry.clockOffsetMs) ? entry.clockOffsetMs : 0;
  const uncertainty = Number.isFinite(entry.clockUncertaintyMs) && entry.clockUncertaintyMs >= 0 ? entry.clockUncertaintyMs : 0;
  const time = event - offset;
  return { time, earliest: time - uncertainty, latest: time + uncertainty, ingested: Date.parse(entry.ingestedAt) };
}

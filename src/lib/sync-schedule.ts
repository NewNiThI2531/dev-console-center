export const SYNC_TIMEZONE = "Asia/Bangkok";

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAYTIME_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes (06:00 - 22:00 ICT)
const NIGHTTIME_INTERVAL_MS = 60 * 60 * 1000; // 1 hour (22:00 - 06:00 ICT)

export const SYNC_SCHEDULE_DESCRIPTION =
  "อัตโนมัติทุก 30 นาที (06:00–22:00) · ทุก 1 ชม. (22:00–06:00)";

function getBangkokParts(date: Date = new Date()) {
  const bkk = new Date(date.getTime() + BANGKOK_OFFSET_MS);
  return {
    hour: bkk.getUTCHours(),
    minute: bkk.getUTCMinutes(),
    second: bkk.getUTCSeconds(),
    ms: bkk.getUTCMilliseconds(),
  };
}

/** Daytime window is 06:00 - 21:59 Asia/Bangkok (next tick at 22:00). */
export function isDaytimeSyncWindow(date: Date = new Date()): boolean {
  const { hour } = getBangkokParts(date);
  return hour >= 6 && hour < 22;
}

/** Returns 30 min during 06:00–22:00 ICT, and 1 hour during 22:00–06:00 ICT. */
export function getSyncIntervalMs(date: Date = new Date()): number {
  return isDaytimeSyncWindow(date) ? DAYTIME_INTERVAL_MS : NIGHTTIME_INTERVAL_MS;
}

/** Short label for Sidebar/UI ("30m" or "1h"). */
export function getSyncCadenceLabel(date: Date = new Date()): "30m" | "1h" {
  return isDaytimeSyncWindow(date) ? "30m" : "1h";
}

/** Milliseconds until the next aligned 30m (daytime) or 1h (nighttime) Bangkok boundary. */
export function getNextSyncDelayMs(date: Date = new Date()): number {
  const { hour, minute, second, ms } = getBangkokParts(date);
  const daytime = hour >= 6 && hour < 22;
  const remMin = daytime ? 30 - (minute % 30) : 60 - minute;
  let delay = remMin * 60_000 - second * 1000 - ms;

  if (delay < 5_000) {
    delay += daytime ? DAYTIME_INTERVAL_MS : NIGHTTIME_INTERVAL_MS;
  }
  return delay;
}

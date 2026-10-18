// Returns "under", "over", or "ok" for a worker's scheduled hours (DASH-4).
export function getHoursStatus(worker) {
  const hours = worker.currentScheduledHours;
  if (hours > worker.weeklyMaxHours) return "over";
  if (hours < worker.weeklyMinHours) return "under";
  return "ok";
}
export function getProjectedHours(worker) {
  const worked = Number(worker.workedHours ?? 0);
  const upcoming = Number(worker.currentScheduledHours ?? 0);
  return Number((worked + upcoming).toFixed(2));
}

export function getHoursStatus(worker) {
  const total = getProjectedHours(worker);
  if (total > Number(worker.weeklyMaxHours)) return "over";
  if (total < Number(worker.weeklyMinHours)) return "under";
  return "ok";
}

export function getWeekRange(offset = 0) {
  const now = new Date();
  const day = now.getUTCDay();
  const daysSinceMonday = day === 0 ? 6 : day -1;

  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday + offset * 7)
  );
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000 - 1); // Sunday 23:59

  return { start: start.toISOString(), end: end.toISOString() };
}
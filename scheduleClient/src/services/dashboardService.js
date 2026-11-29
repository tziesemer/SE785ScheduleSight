import { getWorkers } from "./workerService";
import { getShifts } from "./shiftService";
import { getWorkstations } from "./workstationService";
import api from "./api";

export const getWorkerStats = async (startDate, endDate) => {
  const response = await api.get("/api/workers/stats", {
    params: {
      start: startDate,
      end: endDate,
    },
  });

  return response.data.data;
};

export async function getDashboardData(startDate, endDate) {
  const [workers, shifts, workstations, workerStats] = await Promise.all([
    getWorkers(),
    getShifts(),
    getWorkstations(),
    getWorkerStats(startDate, endDate),
  ]);

  return {
    workers,
    shifts,
    workstations,
    workerStats,
  };
}

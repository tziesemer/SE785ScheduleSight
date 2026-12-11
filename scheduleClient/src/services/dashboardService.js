import { getWorkers } from "./workerService";
import { getShifts } from "./shiftService";
import { getWorkstations } from "./workstationService";
import api from "./api";

export const getWorkerStats = async (startDate, endDate, status) => {
  const response = await api.get("/api/workers/stats", {
    params: {
      start: startDate,
      end: endDate,
      status,
    },
  });

  return response.data.data;
};

export async function getDashboardData(startDate, endDate, status) {
  const [workers, shifts, workstations, workerStats] = await Promise.all([
    getWorkers(),
    getShifts(),
    getWorkstations(),
    getWorkerStats(startDate, endDate, status),
  ]);

  return {
    workers,
    shifts,
    workstations,
    workerStats,
  };
}

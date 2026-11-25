/**
 * @fileoverview Provides utility functions for aggregating worker statistics from shift logs, including total hours worked and breakdowns of shifts and hours per workstation.
 * @module utils/aggregateWorkerStats
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.1
 */



export interface ShiftLog {
  workerId: string;
  workerName: string;
  workstation: string;
  hours: number;
}

export interface WorkstationMetrics {
  timesWorked: number;
  hoursAtStation: number;
}

export interface WorkerStats {
  workerName: string;
  hoursWorked: number;
  workstationsWorked: Record<string, WorkstationMetrics>;
}

export type WorkerStatsMap = Record<string, WorkerStats>;

/**
 * Aggregates raw shift logs into a dictionary keyed by workerId,
 * tracking total hours and a breakdown of shifts/hours per workstation.
 */
export function aggregateWorkerStats(shiftLogs: readonly ShiftLog[]): WorkerStatsMap {
  const statsMap: WorkerStatsMap = {};

  for (const shift of shiftLogs) {
    const { workerId, workerName, workstation, hours } = shift;

    if (!statsMap[workerId]) {
      statsMap[workerId] = {
        workerName,
        hoursWorked: 0,
        workstationsWorked: {},
      };
    }

    const worker = statsMap[workerId];
    worker.hoursWorked += hours;

    if (!worker.workstationsWorked[workstation]) {
      worker.workstationsWorked[workstation] = {
        timesWorked: 0,
        hoursAtStation: 0,
      };
    }

    worker.workstationsWorked[workstation].timesWorked += 1;
    worker.workstationsWorked[workstation].hoursAtStation += hours;
  }

  return statsMap;
}
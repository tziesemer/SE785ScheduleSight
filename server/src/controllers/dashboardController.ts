/**
 * @fileoverview Controller for aggregating top-level dashboard KPIs and understaffed shift alerts.
 * @module controllers/dashboardController.ts
 * @author Thomas Z McMahon 
 * @version 0.1
 */

import { Request, Response } from 'express';
import { Worker } from '../models/Profiles';
import { Account } from '../models/Account';
import { Shift } from '../models/shift';
import { Workstation } from '../models/Workstation';

export interface StaffingAlert {
  shiftId: string;
  shiftName: string;
  startsAt: Date;
  endsAt: Date;
  workstationId: string;
  workstationName: string;
  requiredWorkers: number;
  assignedWorkers: number;
  missingWorkers: number;
}

export const getDashboardSummary = async (req: Request, res: Response): Promise<void> => {
  try {
    const { start, end } = req.query;

    if (start && Number.isNaN(new Date(String(start)).getTime())) {
      res.status(400).json({ message: 'Invalid start date.' });
      return;
    }
    if (end && Number.isNaN(new Date(String(end)).getTime())) {
      res.status(400).json({ message: 'Invalid end date.' });
      return;
    }

    // Default shift scope: active/upcoming non-cancelled shifts from now forward
    // unless explicit ?start & ?end bounds are passed
    const now = new Date();
    const shiftFilter: Record<string, any> = {
      status: { $nin: ['cancelled', 'completed'] },
    };

    if (start && end) {
      shiftFilter.startsAt = { $lt: new Date(String(end)) };
      shiftFilter.endsAt = { $gt: new Date(String(start)) };
    } else {
      shiftFilter.endsAt = { $gt: now };
    }

    // Run independent DB queries in parallel
    const [activeWorkerProfileIds, workstationCount, shifts] = await Promise.all([
      Account.distinct('profile', {
        accountType: 'Worker',
        accountStatus: { $ne: 'inactive' },
      }),
      Workstation.countDocuments(),
      Shift.find(shiftFilter)
        .populate('workstationAssignments.workstationId', 'name')
        .sort({ startsAt: 1 })
        .lean(),
    ]);

    const workerCount = await Worker.countDocuments({
      _id: { $in: activeWorkerProfileIds },
      isActive: true,
    });

    const staffingAlerts: StaffingAlert[] = [];

    for (const shift of shifts) {
      for (const reqItem of shift.workstationAssignments || []) {
        const activeAssignments = (reqItem.assignments || []).filter(
          (a: any) => !['cancelled', 'no_show'].includes(a.status)
        );

        const assignedWorkers = activeAssignments.length;
        const requiredWorkers = Number(reqItem.requiredWorkers ?? 1);
        const missingWorkers = requiredWorkers - assignedWorkers;

        if (missingWorkers > 0) {
          const workstationDoc = reqItem.workstationId as any;
          staffingAlerts.push({
            shiftId: shift._id.toString(),
            shiftName: shift.name || 'Unnamed Shift',
            startsAt: shift.startsAt,
            endsAt: shift.endsAt,
            workstationId:
              workstationDoc?._id?.toString() || reqItem.workstationId?.toString() || '',
            workstationName: workstationDoc?.name || 'Unassigned Station',
            requiredWorkers,
            assignedWorkers,
            missingWorkers,
          });
        }
      }
    }

    res.status(200).json({
      workerCount,
      shiftCount: shifts.length,
      workstationCount,
      understaffedCount: staffingAlerts.length,
      staffingAlerts,
    });
  } catch (error: any) {
    console.error('Error building dashboard summary:', error);
    res.status(500).json({ message: 'Failed to retrieve dashboard summary.' });
  }
};
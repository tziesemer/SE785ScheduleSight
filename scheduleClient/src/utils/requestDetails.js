// Helpers for turning a schedule request (which only stores IDs) into readable shift details

import { getShiftById } from "../services/shiftService";

export const idOf = (value) => String(value?._id ?? value ?? "");

export const workerName = (worker) => worker?.name ?? worker?.userID ?? "Unknown worker";

export async function loadShiftsForRequests(requests) {
    const ids = new Set();
    requests.forEach((r) => {
        if (r.shiftId) ids.add(idOf(r.shiftId));
        if (r.targetShiftId) ids.add(idOf(r.targetShiftId));
    });

    const entries = await Promise.all(
        [...ids].map(async (id) => {
            try {
                return [id, await getShiftById(id)];
            } catch {
                return [id, null]; // shift deleted or unreachable
            }
        }),
    );
    return Object.fromEntries(entries);
}

export function describeSlot(shift, requirementId, assignmentId) {
    if (!shift) return null;

    const requirement = shift.workstationAssignments?.find((ws) => idOf(ws._id) === idOf(requirementId));
    const assignment = requirement?.assignments?.find((a) => idOf(a._id) === idOf(assignmentId));

    return {
        shiftName: shift.name,
        workstationName: requirement?.workstationId?.name,
        startsAt: assignment?.startsAt ?? requirement?.startsAt ?? shift.startsAt,
        endsAt: assignment?.endsAt ?? requirement?.endsAt ?? shift.endsAt,
    };
}

export function describeRequest(request, shiftsById) {
    const pinned = request.affectedAssignmentIds?.[0] ?? {};

    const requesterSlot = describeSlot(
        shiftsById[idOf(request.shiftId)],
        pinned.requirementId,
        pinned.assignmentId,
    );

    const targetSlot = request.requestType === "swap" ? describeSlot(
        shiftsById[idOf(request.targetShiftId)],
        pinned.targetRequirementId,
        pinned.targetAssignmentId,
    ) : null;

    return { requesterSlot, targetSlot };
}
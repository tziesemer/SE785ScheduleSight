import api from "./api";

const BASE = "/api/schedule-requests";


// SHIFTS
export const getMyUpcomingShifts = async (workerId, start, end) => {
    const response = await api.get(`/api/shifts/worker/${workerId}`, {
        params: { start, end },
    });
    return response.data;
}

// WORKER: requests I've sent or received
export async function getMyRequests() {
    const response = await api.get(BASE);
    return response.data.requests;
}

// WORKER: time off / drop a shift
export async function submitTimeOffRequest({ shiftId, requirementId, assignmentId, reason }) {
    const response = await api.post(`${BASE}/time-off`, {
        shiftId, affectedAssignmentIds: [{ requirementId, assignmentId }], reason,
    });
    return response.data.request;
}

// WORKER: trading (swap) a shift
// GET eligible peers
export async function getEligiblePeers() {
    const response = await api.get(`${BASE}/eligible-peers`);
    return response.data.peers;
}

// POST swap
export async function submitSwapRequest({ targetWorkerId, requesterAssignment, targetAssignment, reason }) {
    const response = await api.post(`${BASE}/swap`, {
        targetWorkerId,
        requesterAssignment,
        targetAssignment,
        reason,
    });
    return response.data.request;
}

// PATCH peer action
export async function respondToSwap(requestId, action) {
    const response = await api.patch(`${BASE}/${requestId}/peer-action`, {
        action,
    });
    return response.data.request;
}

// MANAGER: review queue
// GET pending requests (different from WORKER: GET my requests)
export async function getRequests({ status, type } = {}) {
    const response = await api.get(BASE, {
        params: { status, type },
    });
    return response.data.requests;
}

// PATCH review
export async function reviewRequest(requestId, decision, rejectionReason) {
    const response = await api.patch(`${BASE}/${requestId}/review`, {
        decision, rejectionReason,
    });
    return response.data.request;
}
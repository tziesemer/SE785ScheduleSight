import api from "./api";

const USE_MOCK = true;

// FAKE DATA

function isoAt(daysFromNow, hour) {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
}

const mockShifts = [
  { _id: "mock-shift-1", name: "Day Shift A", startsAt: isoAt(1, 8),  endsAt: isoAt(1, 16), workstationName: "Front Desk" },
  { _id: "mock-shift-2", name: "Evening B",   startsAt: isoAt(3, 16), endsAt: isoAt(3, 22), workstationName: "Packing" },
  { _id: "mock-shift-3", name: "Day Shift A", startsAt: isoAt(6, 8),  endsAt: isoAt(6, 16), workstationName: "Front Desk" },
];

const mockRequests = [];

const wait = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));

function fakeHttpError(status, message) {
    const err = new Error(message);
    err.response = { status, data: { message } };
    return err;
}

// SHIFTS
export async function getMyUpcomingShifts(workerProfileId) {
    if (USE_MOCK) {
        await wait();
        return mockShifts;
    }

    const response = await api.get(`/api/shifts/worker/${workerProfileId}`);
    return response.data.assignments;
}

// REQUESTS

// GET /api/requests?mine=true -> { count, requests: [...] }
export async function getMyRequests() {
    if (USE_MOCK) {
        await wait(200);
        return [...mockRequests];
    }
    const response = await api.get("/api/requests", { params: { mine: true } });
    return response.data.requests;
}

// POST /api/requests/time-off { shiftId, reason } -> 201 { message, request }
export async function submitTimeOffRequest({ shiftId, reason }) {
    if (USE_MOCK) {
        await wait();
        
        const duplicate = mockRequests.find(
            (r) => r.shiftId === shiftId && r.status === "pending"
        );
        if (duplicate) {
            throw fakeHttpError(409, "You already have a pending request for this shift.");
        }

        const request = {
            _id: `mock-req-${mockRequests.length + 1}`,
            requestType: "time_off",
            shiftId,
            reason,
            status: "pending",
            submissionAt: new Date().toISOString(),
        };
        mockRequests.push(request);
        return request;
    }

    const response = await api.post("/api/requests/time-off", { shiftId, reason });
    return response.data.request;
}
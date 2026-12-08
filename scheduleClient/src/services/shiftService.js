import api from "./api";

export const getShifts = async (start, end) => {
  const params = {};

  if (start && end) {
    params.start = start;
    params.end = end;
  }

  const response = await api.get("/api/shifts", {
    params,
  });

  return response.data;
};

export const getShiftById = async (id) => {
  const response = await api.get(`/api/shifts/${id}`);

  return response.data;
};

export const createShift = async (payload) => {
  const response = await api.post("/api/shifts", payload);

  return response.data;
};

export const addWorkstationRequirement = async (shiftId, payload) => {
  const response = await api.post(
    `/api/shifts/${shiftId}/workstations`,
    payload,
  );

  return response.data;
};
export const assignWorker = async (
  shiftId,
  workstationAssignmentId,
  payload,
) => {
  const response = await api.post(
    `/api/shifts/${shiftId}/workstations/${workstationAssignmentId}/assignments`,
    payload,
  );

  return response.data;
};
export const updateShift = async (shiftId, payload) => {
  const response = await api.patch(`/api/shifts/${shiftId}`, payload);

  return response.data;
};
export const removeAssignment = async (shiftId, reqId, assignId) => {
  const response = await api.delete(
    `/api/shifts/${shiftId}/workstations/${reqId}/assignments/${assignId}`,
  );

  return response.data;
};
export const publishShift = async (shiftId) => {
  const response = await api.post(`/api/shifts/${shiftId}/publish`);

  return response.data;
};
export const completeShift = async (shiftId) => {
  const response = await api.post(`/api/shifts/${shiftId}/complete`);

  return response.data;
};
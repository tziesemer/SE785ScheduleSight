// Every call the frontend makes to the Worker API goes through here.
// Pages never call axios directly; they call these functions. When the
// backend changes (a URL, a response shape), fix it in ONE place.

import api from "./api";

export async function getWorkers(filters = {}) {
  const response = await api.get("/api/workers", { params: filters });
  return response.data.workers;
}

export async function getWorkersWithWindow(filters = {}) {
  const response = await api.get("/api/workers", { params: filters });
  return {
    workers: response.data.workers,
    scheduleWindow: response.data.scheduleWindow,
  };
}

export async function getWorkerById(id) {
  const response = await api.get(`/api/workers/${id}`);
  return response.data.worker;
}

export async function createWorker(workerData) {
  const response = await api.post("/api/workers", workerData);
  return response.data.worker;
}

export async function updateWorker(id, changes) {
  const response = await api.put(`/api/workers/${id}`, changes);
  return response.data.worker;
}

export async function deleteWorker(id) {
  const response = await api.delete(`/api/workers/${id}`);
  return response.data;
}
// Every call the frontend makes to the Worker API goes through here.
// Pages never call axios directly; they call these functions. When the
// backend changes (a URL, a response shape), you fix it in ONE place.

import api from "./api";
import { mockWorkers } from "../mocks/workers";

// Flip to false once /api/workers routes are running.
const USE_MOCKS = true;

// Pretends to be a slow network to see loading states.
const fakeDelay = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------
// GET /api/workers   (optional query: designation, search, minHours, maxHours)
// ---------------------------------------------------------------
export async function getWorkers(filters = {}) {
  if (USE_MOCKS) {
    await fakeDelay();
    let results = [...mockWorkers];

    if (filters.designation) {
      results = results.filter((w) => w.designation === filters.designation);
    }

    if (filters.search) {
      const term = filters.search.toLowerCase();
      results = results.filter((w) => w.name.toLowerCase().includes(term) ||
      w.email.toLowerCase().includes(term) ||
      w.username.toLowerCase().includes(term));
    }

    return results;
  }

  const response = await api.get("/api/workers", { params: filters });
  return response.data;
}

// ---------------------------------------------------------------
// GET /api/workers/:id
// ---------------------------------------------------------------
export async function getWorkerById(id) {
  if (USE_MOCKS) {
    await fakeDelay();
    const searchedWorker = mockWorkers.find((w) => w._id === id);

    if (!searchedWorker) {
      throw new Error("Worker not found");
    }

    return searchedWorker;
  }

  const response = await api.get(`/api/workers/${id}`);
  return response.data;
}

// ---------------------------------------------------------------
// POST /api/workers
// ---------------------------------------------------------------
export async function createWorker(workerData) {
  if (USE_MOCKS) {
    await fakeDelay();
    const newWorker = { ...workerData, _id: `acc-${Date.now()}`, currentScheduledHours: 0, workedHours: 0 };
    mockWorkers.push(newWorker);
    return newWorker;
  }

  const response = await api.post("/api/workers", workerData);
  return response.data;
}

// ---------------------------------------------------------------
// PUT /api/workers/:id   (only send the fields that changed)
// ---------------------------------------------------------------
export async function updateWorker(id, changes) {
  if (USE_MOCKS) {
    await fakeDelay();
    const workerToUpdate = mockWorkers.find((w) => w._id === id);

    if (!workerToUpdate) {
      throw new Error("Worker not found");
    }

    Object.assign(workerToUpdate, changes);
    return workerToUpdate;
  }

  const response = await api.put(`/api/workers/${id}`, changes);
  return response.data;
}

// ---------------------------------------------------------------
// DELETE /api/workers/:id
// ---------------------------------------------------------------
export async function deleteWorker(id) {
  if (USE_MOCKS) {
    await fakeDelay();
    const indexToDelete = mockWorkers.findIndex((w) => w._id === id);

    if (indexToDelete === -1) {
      throw new Error("Worker not found");
    }

    mockWorkers.splice(indexToDelete, 1);
    return;
  }

  const response = await api.delete(`/api/workers/${id}`);
  return response.data;
}
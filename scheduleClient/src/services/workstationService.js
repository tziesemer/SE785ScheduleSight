import api from "./api";

export const getWorkstations = async () => {
  const response = await api.get("/api/workstations");
  return response.data;
};

export const createWorkstation = async (data) => {
  const response = await api.post("/api/workstations", data);

  return response.data;
};

export const updateWorkstation = async (id, data) => {
  const response = await api.put(`/api/workstations/${id}`, data);

  return response.data;
};

export const reorderWorkstations = async (orderedIds) => {
  const response = await api.put("/api/workstations/reorder", { orderedIds});
  
  return response.data;
}

export const deleteWorkstation = async (id) => {
  const response = await api.delete(`/api/workstations/${id}`);

  return response.data;
};

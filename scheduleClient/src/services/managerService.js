import api from "./api";

export const getManagers = async ({
  search = "",
  page = 1,
  limit = 50,
} = {}) => {
  const response = await api.get("/api/managers", {
    params: {
      search,
      page,
      limit,
    },
  });

  return response.data.managers;
};

export const createManager = async (data) => {
  const response = await api.post("/api/managers", data);

  return response.data;
};

export const updateManager = async (id, data) => {
  const response = await api.patch(`/api/managers/${id}`, data);

  return response.data;
};

export const deleteManager = async (id) => {
  const response = await api.delete(`/api/managers/${id}`);

  return response.data;
};

export const getManager = async (id) => {
  const response = await api.get(`/api/managers/${id}`);

  return response.data.manager;
};

import api from "./api";

export const getNotifications = async (page = 1, limit = 20) => {
  const response = await api.get("/api/notifications", {
    params: {
      page,
      limit,
    },
  });

  return response.data.data;
};

export const markNotificationRead = async (notificationId) => {
  const response = await api.patch(`/api/notifications/${notificationId}/read`);

  return response.data;
};

export const markAllNotificationsRead = async () => {
  const response = await api.patch("/api/notifications/read-all");

  return response.data;
};

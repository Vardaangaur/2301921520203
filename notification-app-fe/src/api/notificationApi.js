import axios from "axios";

const API = axios.create({
  baseURL: "http://localhost:5000",
});

export const getNotifications = async (page, limit, type) => {
  const response = await API.get("/notifications", {
    params: {
      page,
      limit,
      notification_type: type === "All" ? "" : type,
    },
  });

  return response.data;
};

export const markNotificationRead = async (id) => {
  const response = await API.patch(`/notifications/${id}/read`);
  return response.data;
};

export const getPriorityNotifications = async () => {
  const response = await API.get("/notifications/priority");
  return response.data;
};
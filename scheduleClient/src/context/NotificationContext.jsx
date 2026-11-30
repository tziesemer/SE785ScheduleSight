import { createContext, useContext, useEffect, useState } from "react";

import { getNotifications } from "../services/notificationService";

import { connectSocket, getSocket } from "../services/socketService";

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([]);

  const [unreadCount, setUnreadCount] = useState(0);

  async function loadNotifications() {
    try {
      const data = await getNotifications();

      setNotifications(data.notifications || []);

      setUnreadCount(data.unreadCount || 0);
    } catch (error) {
      console.error(error);
    }
  }

  useEffect(() => {
    loadNotifications();

    const socket = getSocket() || connectSocket();

    if (!socket) {
      return;
    }

    const handleNewNotification = (notification) => {
      setNotifications((prev) => [notification, ...prev]);

      setUnreadCount((prev) => prev + 1);
    };

    socket.on("notification:new", handleNewNotification);

    socket.on("connect", loadNotifications);

    return () => {
      socket.off("notification:new", handleNewNotification);

      socket.off("connect", loadNotifications);
    };
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        setNotifications,

        unreadCount,
        setUnreadCount,

        loadNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}

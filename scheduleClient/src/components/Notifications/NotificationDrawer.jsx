import { useEffect, useState } from "react";

import {
  Drawer,
  Typography,
  Button,
  Divider,
  CircularProgress,
  Chip,
} from "@mui/material";

import { useNotifications } from "../../context/NotificationContext";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "../../services/notificationService";
import { useNavigate } from "react-router-dom";
import { getNotificationRoute } from "../../utils/notificationNavigation";
import useAuthStore from "../../store/authStore";

function NotificationDrawer({
  open,
  onClose,
}) {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const accountType = useAuthStore((state) => state.account?.accountType);
  const {
    notifications,
    setNotifications,

    unreadCount,
    setUnreadCount,
  } = useNotifications();

 async function handleRead(notificationId) {
   try {
     await markNotificationRead(notificationId);

     setNotifications((prev) =>
       prev.map((notification) =>
         notification._id === notificationId
           ? {
               ...notification,
               isRead: true,
             }
           : notification,
       ),
     );

     setUnreadCount((count) => Math.max(0, count - 1));
   } catch (error) {
     console.error(error);
   }
 }

async function handleReadAll() {
  try {
    await markAllNotificationsRead();

    setNotifications((prev) =>
      prev.map((notification) => ({
        ...notification,
        isRead: true,
      })),
    );

    setUnreadCount(0);
  } catch (error) {
    console.error(error);
  }
}
  async function handleNotificationClick(notification) {
    try {
      if (!notification.isRead) {
        await handleRead(notification._id);
      }

      navigate(getNotificationRoute(notification, accountType));

      onClose();
    } catch (error) {
      console.error(error);
    }
  }

  return (
    <Drawer
      anchor="left"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: 420,
          ml: "280px",
          boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
        },
      }}
    >
      <div
        style={{
          height: "100%",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            padding: "20px",
            borderBottom: "1px solid #e5e7eb",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Typography variant="h6" fontWeight={700}>
              Notifications
            </Typography>

            <Chip
              label={`${unreadCount} unread`}
              color="primary"
              size="small"
            />
          </div>

          <Button size="small" sx={{ mt: 2 }} onClick={handleReadAll}>
            Mark All Read
          </Button>
        </div>

        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "16px",
          }}
        >
          {loading && (
            <div
              style={{
                textAlign: "center",
                marginTop: "32px",
              }}
            >
              <CircularProgress />
            </div>
          )}

          {!loading && notifications.length === 0 && (
            <Typography color="text.secondary">
              No notifications found.
            </Typography>
          )}

          {!loading &&
            notifications.map((notification) => (
              <div
                key={notification._id}
                onClick={() => handleNotificationClick(notification)}
                style={{
                  padding: "14px",
                  marginBottom: "12px",
                  borderRadius: "12px",
                  cursor: "pointer",
                  background: notification.isRead ? "#ffffff" : "#eef4ff",
                  border: notification.isRead
                    ? "1px solid #e5e7eb"
                    : "1px solid #bfd7ff",
                  transition: "all 0.2s ease",
                }}
              >
                <Typography fontWeight={600} sx={{ mb: 1 }}>
                  {notification.title || "Notification"}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    mt: 1,
                  }}
                >
                  {notification.message}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{
                    display: "block",
                    mt: 1,
                  }}
                >
                  {new Date(notification.createdAt).toLocaleString()}
                </Typography>
              </div>
            ))}
        </div>

        <Divider />
      </div>
    </Drawer>
  );
}

export default NotificationDrawer;

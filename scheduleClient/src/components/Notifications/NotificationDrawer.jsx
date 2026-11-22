import { useEffect, useState } from "react";

import {
  Drawer,
  Typography,
  Button,
  Divider,
  CircularProgress,
  Chip,
} from "@mui/material";

import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "../../services/notificationService";

function NotificationDrawer({ open, onClose, onNotificationsChanged }) {
  const [loading, setLoading] = useState(false);

  const [notifications, setNotifications] = useState([]);

  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (open) {
      loadNotifications();
    }
  }, [open]);

  async function loadNotifications() {
    try {
      setLoading(true);

      const data = await getNotifications();

      setNotifications(data.notifications || []);

      setUnreadCount(data.unreadCount || 0);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  async function handleRead(notificationId) {
    try {
      await markNotificationRead(notificationId);

      await loadNotifications();
      onNotificationsChanged?.();
    } catch (error) {
      console.error(error);
    }
  }

  async function handleReadAll() {
    try {
      await markAllNotificationsRead();

      await loadNotifications();
      onNotificationsChanged?.();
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
          width: 380,
          ml: "280px",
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
                onClick={() =>
                  !notification.isRead && handleRead(notification._id)
                }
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
                <Typography fontWeight={600}>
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

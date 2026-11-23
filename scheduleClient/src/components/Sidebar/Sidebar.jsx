import { NavLink, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import useAuthStore from "../../store/authStore";
import { ROLES } from "../../utils/roles";
import "./Sidebar.css";

import NotificationDrawer from "../Notifications/NotificationDrawer";
import { getNotifications } from "../../services/notificationService";
// One menu per role
const MANAGER_MENU = [
//   { title: "Today's Schedule", path: "/today" },
  { title: "Workers", path: "/workers" },
  { title: "Schedules", path: "/schedules" },
  { title: "Workstations", path: "/workstations" },
  { title: "Requests", path: "/requests" },
  {
    title: "Daily Schedule",
    path: "/daily-schedule",
  },
  {
    title: "Weekly Board",
    path: "/weekly-board",
  },
];
const ADMIN_MENU = [
  { title: "Managers", path: "/managers" },
].concat(MANAGER_MENU); // Admins can do everything managers can, so just add the "Managers" menu item to the front of the manager menu.
const WORKER_MENU = [
  { title: "My Shifts", path: "/my-shifts" },
  // coming soon: { title: "Tradeboard", path: "tradeboard" },
];


function Sidebar() {
    const navigate = useNavigate();
    
    // This component re-renders automatically if the account changes (i.e. on logout).
    const account = useAuthStore((state) => state.account);
    const logout = useAuthStore((state) => state.logout);
    const [showNotifications, setShowNotifications] = useState(false);

    const [unreadCount, setUnreadCount] = useState(0);
    const menuItems = account?.accountType === ROLES.WORKER ? WORKER_MENU : account?.accountType === ROLES.ADMIN ? ADMIN_MENU : MANAGER_MENU;
    useEffect(() => {
    loadNotificationCount();
    }, []);

    async function loadNotificationCount() {
    try {
        const data = await getNotifications();
        setUnreadCount(data.unreadCount || 0);
    } catch (error) {
        console.error(error);
    }
    }
    const handleLogout = () => {
        logout(); // clears store and localStorage
        localStorage.removeItem(
            "tempToken"
        );
        navigate("/", { replace: true });
    };

    return (
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="logo-icon" />

          <span>ScheduleSight</span>
        </div>
        <button
          className="notification-btn"
          onClick={() => setShowNotifications(true)}
        >
          🔔 Notifications
          {unreadCount > 0 && (
            <span className="notification-badge">{unreadCount}</span>
          )}
        </button>
        <nav>
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                isActive ? "sidebar-link active" : "sidebar-link"
              }
            >
              {item.title}
            </NavLink>
          ))}

          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </nav>
        <NotificationDrawer
          open={showNotifications}
          onClose={() => setShowNotifications(false)}
          onNotificationsChanged={loadNotificationCount}
        />
      </aside>
    );
}

export default Sidebar;
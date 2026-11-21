import { NavLink, useNavigate } from "react-router-dom";
import useAuthStore from "../../store/authStore";
import { ROLES } from "../../utils/roles";
import "./Sidebar.css";

// One menu per role
const MANAGER_MENU = [
  { title: "Today's Schedule", path: "/today" },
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

const WORKER_MENU = [
    { title: "My Shifts", path: "/my-shifts" },
    // coming soon: { title: "Tradeboard", path: "tradeboard" },
];


function Sidebar() {
    const navigate = useNavigate();
    
    // This component re-renders automatically if the account changes (i.e. on logout).
    const account = useAuthStore((state) => state.account);
    const logout = useAuthStore((state) => state.logout);

    const menuItems = account?.accountType === ROLES.WORKER ? WORKER_MENU : MANAGER_MENU;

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

                <span>
                    ScheduleSight
                </span>
            </div>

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

                <button
                    className="logout-btn"
                    onClick={handleLogout}
                >
                    Logout
                </button>

            </nav>
        </aside>
    );
}

export default Sidebar;
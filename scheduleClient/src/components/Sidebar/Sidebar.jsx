import { NavLink, useNavigate } from "react-router-dom";
import "./Sidebar.css";

function Sidebar() {
    const navigate = useNavigate();

    const accountType =
        localStorage.getItem("accountType");

    const managerLinks = [
        {
            title: "Workers",
            path: "/workers",
        },
        {
            title: "Workstations",
            path: "/workstations",
        },
        {
            title: "Schedules",
            path: "/schedules",
        },
    ];

    const workerLinks = [
        {
            title: "My Schedule",
            path: "/my-schedule",
        },
    ];

    const links =
        accountType === "Worker"
            ? workerLinks
            : managerLinks;

    const handleLogout = () => {
        localStorage.removeItem(
            "authToken"
        );

        localStorage.removeItem(
            "accountType"
        );

        localStorage.removeItem(
            "tempToken"
        );

        navigate("/");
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

                {links.map((item) => (
                    <NavLink
                        key={item.path}
                        to={item.path}
                        className={({ isActive }) =>
                            isActive
                                ? "sidebar-link active"
                                : "sidebar-link"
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
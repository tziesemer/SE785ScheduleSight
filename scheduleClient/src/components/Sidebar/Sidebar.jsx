import { NavLink } from "react-router-dom";
import "./Sidebar.css";

function Sidebar() {
    const menuItems = [
        {
            title: "Today's Schedule",
            path: "/today",
        },
        {
            title: "Workers",
            path: "/workers",
        },
        {
            title: "Schedules",
            path: "/schedules",
        },
        {
            title: "Workstations",
            path: "/workstations",
        },
    ];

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
                            isActive
                                ? "sidebar-link active"
                                : "sidebar-link"
                        }
                    >
                        {item.title}
                    </NavLink>
                ))}
            </nav>

        </aside>
    );
}

export default Sidebar;

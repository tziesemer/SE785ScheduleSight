import { NavLink, useNavigate } from "react-router-dom";
import "./Sidebar.css";


function Sidebar() {
const navigate = useNavigate();
    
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
        {
            title: "Logout",
            path: "/",
        },
    ];
    const handleLogout = () => {

        localStorage.removeItem(
            "authToken"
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
                {menuItems.map((item) => (
                    <>
                        {item.title !== "Logout" && (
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
                    </NavLink>)}
                    {item.title === "Logout" && (
                        <button
                            className="logout-btn"
                            onClick={handleLogout}
                        >
                            Logout
                        </button>
                    )}
                    </>
                ))}
            </nav>

        </aside>
    );
}

export default Sidebar;

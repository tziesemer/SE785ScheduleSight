import Sidebar from "../Sidebar/Sidebar";
import { NotificationProvider } from "../../context/NotificationContext";

function Layout({ children }) {
  return (
    <NotificationProvider>
      <div
        style={{
          display: "flex",
          minHeight: "100vh",
        }}
      >
        <Sidebar />

        <main
          style={{
            flex: 1,
            background: "#f8f8f8",
          }}
        >
          {children}
        </main>
      </div>
    </NotificationProvider>
  );
}

export default Layout;
import Sidebar from "../Sidebar/Sidebar";

function Layout({ children }) {
    return (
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
    );
}

export default Layout;
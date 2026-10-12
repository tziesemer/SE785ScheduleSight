import { Navigate } from "react-router-dom";

function AuthGuard({ children }) {

    const token =
        localStorage.getItem("authToken");

    if (!token) {
        return <Navigate to="/" />;
    }

    return children;
}

export default AuthGuard;
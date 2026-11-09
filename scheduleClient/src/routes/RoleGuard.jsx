import { Navigate } from "react-router-dom";
import useAuthStore from "../store/authStore";
import { homePathFor } from "../utils/roles";

function RoleGuard({ allow, children }) {
    const account = useAuthStore((state) => state.account);
    const token = useAuthStore((state) => state.token);

    if (!token || !account) {
        return <Navigate to="/" replace />;
    }

    if (!allow.includes(account.accountType)) {
        return <Navigate to={homePathFor(account.accountType)} replace />;
    }

    return children;
}

export default RoleGuard;
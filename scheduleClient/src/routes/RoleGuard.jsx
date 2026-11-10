import { Navigate } from "react-router-dom";

function RoleGuard({
    allowedRoles,
    children,
}) {
    const accountType =
        localStorage.getItem(
            "accountType"
        );

    if (
        !allowedRoles.includes(
            accountType
        )
    ) {
        return (
            <Navigate
                to="/unauthorized"
                replace
            />
        );
    }

    return children;
}

export default RoleGuard;
// Role helpers

// server sends back `account.accountType` when you log in.

export const ROLES = {
    ADMIN: "Admin",
    MANAGER: "Manager",
    WORKER: "Worker",
};

// Admins can do everything managers can, so most "manager-only" screens should allow both
export const MANAGER_ROLES = [ROLES.ADMIN, ROLES.MANAGER];
export const WORKER_ROLES = [ROLES.WORKER];

export function homePathFor(accountType) {
    if (accountType === ROLES.WORKER) return "my-shifts";
    if (MANAGER_ROLES.includes(accountType)) return "/dashboard";
    return "/"; // unknown role, so send them to login page
}
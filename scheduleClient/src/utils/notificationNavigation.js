import { ROLES, homePathFor } from "./roles";

// Types WORKERS receive
const WORKER_ROUTES = {
  SWAP_RECEIVED: "/my-shifts",
  SWAP_DECLINED_BY_PEER: "/my-shifts",
  REQUEST_APPROVED: "/my-shifts",
  REQUEST_REJECTED: "/my-shifts",
  SCHEDULE_PUBLISHED: "/my-shifts",
  SHIFT_UPDATED: "/my-shifts",
};

// Types MANAGERS/ADMINS receive
const MANAGER_ROUTES = {
  TIME_OFF_REQUESTED: "/requests",
  SWAP_PENDING_MANAGER: "/requests",
};

export function getNotificationRoute(notification, accountType) {
  const routes = accountType === ROLES.WORKER ? WORKER_ROUTES : MANAGER_ROUTES;

  return routes[notification.type] ?? homePathFor(accountType);
}

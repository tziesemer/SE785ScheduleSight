export function getNotificationRoute(notification) {
  switch (notification.type) {
    case "TIME_OFF_REQUESTED":
      return "/requests";

    case "SWAP_PENDING_MANAGER":
      return "/requests";

    case "SWAP_RECEIVED":
      return "/requests";

    case "TIME_OFF_APPROVED":
      return "/my-shifts";

    case "TIME_OFF_REJECTED":
      return "/my-shifts";

    case "SHIFT_ASSIGNED":
      return "/my-shifts";

    case "SHIFT_PUBLISHED":
      return "/my-shifts";

    default:
      return "/";
  }
}

// Turns error from API call into user-friendly message

export function getErrorMessage(err, fallback = "Something went wrong. Please try again.") {
    const serverMessage = err?.response?.data?.message;
    if (serverMessage) {
        return serverMessage;
    }

    if (err?.request && !err?.response) {
        return "Couldn't reach the server. Check your connection and try again.";
    }

    return fallback;
}
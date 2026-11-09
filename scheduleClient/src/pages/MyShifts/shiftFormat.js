// Turns a shift's ISO UTC timestamps into readable local text

export function formatShiftWhen(shift) {
    const start = new Date(shift.startsAt);
    const end = new Date(shift.endsAt);

    const day = start.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
    });
    const time = { hour: "numeric", minute: "2-digit" };

    return `${day}: ${start.toLocaleTimeString(undefined, time)} - ${end.toLocaleTimeString(undefined, time)}`;
}
// Helpers for creating a shift as "start date + start time + duration" instead of manually selecting an "end time"

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;

export const START_HOUR_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);
export const DURATION_HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => i + 1);
export const MINUTE_OPTIONS = [0, 15, 30, 45];
export const EMPTY_SHIFT_TIMES = {
    date: "",
    startHour: "",
    startMinute: "0",
    startPeriod: "AM",
    durationHours: "",
    durationMinutes: "0",
};

// 12-hour clock -> 24-hour clock
function to24Hour(hour12, period) {
    const hour = Number(hour12) % 12;
    return period === "PM" ? hour + 12 : hour;
}

// Turns dropdown choices into real Date objects.
export function buildShiftTimes({ date, startHour, startMinute, startPeriod, durationHours, durationMinutes }) {
    if (!date || startHour === "" || durationHours === "") {
        return null;
    }

    const [year, month, day] = date.split("-").map(Number);
    const startsAt = new Date(year, month - 1, day, to24Hour(startHour, startPeriod), Number(startMinute));

    const durationInMinutes = Number(durationHours) * 60 + Number(durationMinutes);

    const endsAt = new Date(startsAt.getTime() + durationInMinutes * MS_PER_MINUTE);

    return { startsAt, endsAt };
}

function formatDateTime(date) {
    const day = date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
    const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return `${day}, ${time}`;
}

export function formatShiftRange(startsAt, endsAt) {
    const startDay = new Date(startsAt.getFullYear(), startsAt.getMonth(), startsAt.getDate());
    const endDay = new Date(endsAt.getFullYear(), endsAt.getMonth(), endsAt.getDate());
    const daysLater = Math.round((endDay - startDay) / MS_PER_DAY);

    const start = formatDateTime(startsAt);

    if (daysLater === 0) {
        const endTime = endsAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        return `${start} -> ${endTime}`;
    }

    const note = daysLater === 1 ? "next day" : `${daysLater} days later`;
    return `${start} -> ${formatDateTime(endsAt)} (${note})`;
}

export function shiftTimesFromDates(startsAtValue, endsAtValue) {
    const startsAt = new Date(startsAtValue);
    const endsAt = new Date(endsAtValue);

    const date = [
        startsAt.getFullYear(),
        String(startsAt.getMonth() + 1).padStart(2, "0"),
        String(startsAt.getDate()).padStart(2, "0"),
    ].join("-");

    const hour24 = startsAt.getHours();
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

    const totalMinutes = Math.round((endsAt - startsAt) / MS_PER_MINUTE);

    return {
        date,
        startHour: String(hour12),
        startMinute: String(startsAt.getMinutes()),
        startPeriod: hour24 < 12 ? "AM" : "PM",
        durationHours: String(Math.floor(totalMinutes / 60)),
        durationMinutes: String(totalMinutes % 60),
    };
}

export function withCurrentValue(options, value) {
    if (value === "" || options.includes(Number(value))) {
        return options;
    }
    return [...options, Number(value)].sort((a, b) => a - b);
}
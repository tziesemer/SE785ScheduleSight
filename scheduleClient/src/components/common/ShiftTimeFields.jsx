// "Shift Start" (date + hour + minute) and "Duration" (hours + minutes)

import { ToggleButton, ToggleButtonGroup } from "@mui/material";
import {
    START_HOUR_OPTIONS,
    DURATION_HOUR_OPTIONS,
    MINUTE_OPTIONS,
    buildShiftTimes,
    formatShiftRange,
    withCurrentValue,
} from "../../utils/shiftTime";

// values: { date, startHour, startMinute, startPeriod, durationHours, durationMinutes }
// onChange: called with just the field that changed, e.g. { startHour: "9" }
// startLabel: optional, the text above the start fields (default "Shift Start")
function ShiftTimeFields({ values, onChange, startLabel = "Shift Start" }) {
    const times = buildShiftTimes(values);

    return (
        <>
            <div className="form-group">
                <label htmlFor="shift-start-date">{startLabel}</label>

                <input
                    id="shift-start-date"
                    type="date"
                    value={values.date}
                    onChange={(e) => onChange({ date: e.target.value })}
                />

                <div className="time-row time-row-spaced">
                    <select
                        aria-label="Start hour"
                        value={values.startHour}
                        onChange={(e) => onChange({ startHour: e.target.value })}
                    >
                        <option value="" disabled>
                            Hour
                        </option>
                        {START_HOUR_OPTIONS.map((hour) => (
                            <option key={hour} value={hour}>
                                {hour}
                            </option>
                        ))}
                    </select>

                    <span className="time-row-text">:</span>

                    <select
                        aria-label="Start minute"
                        value={values.startMinute}
                        onChange={(e) => onChange({ startMinute: e.target.value })}
                    >
                        {withCurrentValue(MINUTE_OPTIONS, values.startMinute).map((minute) => (
                            <option key={minute} value={minute}>
                                {String(minute).padStart(2, "0")}
                            </option>
                        ))}
                    </select>

                    <ToggleButtonGroup
                        exclusive
                        color="primary"
                        aria-label="AM or PM"
                        value={values.startPeriod}
                        onChange={(e, newPeriod) => {
                            // Clicking the button that's already selected sends null.
                            // Ignore that so one of AM/PM is always picked.
                            if (newPeriod !== null) {
                                onChange({ startPeriod: newPeriod });
                            }
                        }}
                        sx={{
                            flexShrink: 0,
                            "& .MuiToggleButton-root": {
                                height: 40,
                                px: 2,
                                fontWeight: 600,
                            },
                            // Make the picked one solid orange so it's hard to miss.
                            "& .MuiToggleButton-root.Mui-selected": {
                                bgcolor: "primary.main",
                                color: "primary.contrastText",
                            },
                            "& .MuiToggleButton-root.Mui-selected:hover": {
                                bgcolor: "primary.dark",
                            },
                        }}
                    >
                        <ToggleButton value="AM">AM</ToggleButton>
                        <ToggleButton value="PM">PM</ToggleButton>
                    </ToggleButtonGroup>
                </div>
            </div>

            <div className="form-group">
                <label htmlFor="shift-duration-hours">Shift Duration</label>

                <div className="time-row">
                    <select
                        id="shift-duration-hours"
                        value={values.durationHours}
                        onChange={(e) => onChange({ durationHours: e.target.value })}
                    >
                        <option value="" disabled>
                            Hours
                        </option>
                        {withCurrentValue(DURATION_HOUR_OPTIONS, values.durationHours).map((hours) => (
                            <option key={hours} value={hours}>
                                {hours}
                            </option>
                        ))}
                    </select>

                    <span className="time-row-text">hours and</span>

                    <select
                        aria-label="Duration minutes"
                        value={values.durationMinutes}
                        onChange={(e) => onChange({ durationMinutes: e.target.value })}
                    >
                        {withCurrentValue(MINUTE_OPTIONS, values.durationMinutes).map((minute) => (
                            <option key={minute} value={minute}>
                                {minute}
                            </option>
                        ))}
                    </select>

                    <span className="time-row-text">minutes</span>
                </div>
            </div>

            <p className="shift-end-text">
                {times
                    ? formatShiftRange(times.startsAt, times.endsAt)
                    : "Pick a start and duration to preview this shift."}
            </p>
        </>
    );
}

export default ShiftTimeFields;
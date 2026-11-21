// Renders one shift slot (from describeSlot) as "Shift name - date/time - workstation"

import { Typography } from "@mui/material";
import { formatShiftWhen } from "../../pages/MyShifts/shiftFormat";

function SlotText({ slot, variant = "body2" }) {
    if (!slot) {
        return (
            <Typography variant={variant} color="textSecondary">
                Shift details unavailable
            </Typography>
        );
    }

    return (
        <Typography variant={variant} component="span">
            <strong>{slot.shiftName}</strong> - {formatShiftWhen(slot)}
            {slot.workstationName && <> - {slot.workstationName}</>}
        </Typography>
    );
}

export default SlotText;
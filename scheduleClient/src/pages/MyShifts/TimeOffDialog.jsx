// "Drop / Time Off" pop-up for one assignment.
// Approval removes the worker from the shift and opens the slot, so this doubles as "drop shift".

import { useState } from "react";
import {
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    TextField,
    Typography,
} from "@mui/material";
import { toast } from "react-toastify";

import AppButton from "../../components/common/AppButton";
import { submitTimeOffRequest } from "../../services/requestService";
import { formatShiftWhen } from "./shiftFormat";
import { getErrorMessage } from "../../utils/getErrorMessage";

const MAX_REASON_LENGTH = 300;

// `assignment` is one item from the schedule's `assignments` array
// (shiftId, shiftName, requirementId, assignmentId, startsAt, endsAt, workstationName...)
function TimeOffDialog({ assignment, onClose, onSaved }) {
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);

    async function handleSubmit() {
        setSaving(true);
        try {
            await submitTimeOffRequest({
                shiftId: assignment.shiftId,
                requirementId: assignment.requirementId,
                assignmentId: assignment.assignmentId,
                reason: reason.trim(),
            });
            toast.success("Drop request sent to your manager.");
            onSaved();
        } catch (err) {
            console.error(err);
            setError(getErrorMessage(err, "Couldn't submit the request. Please try again."));
        } finally {
            setSaving(false);
        }
    }

    return (
        <Dialog open={assignment !== null} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
            <DialogTitle>Drop shift / request time off</DialogTitle>

            <DialogContent>
                {assignment && (
                    <Typography sx={{ mb: 2 }}>
                        <strong>{assignment.shiftName}</strong> · {formatShiftWhen(assignment)}
                        {assignment.workstationName && <> · {assignment.workstationName}</>}
                    </Typography>
                )}

                <TextField
                    label="Reason (optional)"
                    placeholder="e.g. Doctor appointment"
                    value={reason}
                    onChange={(e) => setReason(e.target.value.slice(0, MAX_REASON_LENGTH))}
                    multiline
                    minRows={3}
                    fullWidth
                    helperText={`${reason.length}/${MAX_REASON_LENGTH} · Your manager will review this request.`}
                />
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button onClick={onClose} disabled={saving}>Cancel</Button>
                <AppButton onClick={handleSubmit} disabled={saving} startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}>
                    {saving ? "Submitting..." : "Submit request"}
                </AppButton>
            </DialogActions>
        </Dialog>
    );
}

export default TimeOffDialog;
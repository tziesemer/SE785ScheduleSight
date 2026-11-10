// "Request Time Off" pop-up for one shift

import { use, useState } from "react";
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    TextField,
    Typography,
} from "@mui/material";

import AppButton from "../../components/common/AppButton";
import { submitTimeOffRequest } from "../../services/requestService";
import { formatShiftWhen } from "./shiftFormat";

const MAX_REASON_LENGTH = 300;

function TimeOffDialog({ shift, onClose, onSaved }) {
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    async function handleSubmit() {
        setError(null);
        setSaving(true);
        try {
            await submitTimeOffRequest({
                shiftId: shift._id,
                reason: reason.trim(),
            });
            onSaved();
        } catch (err) {
            setError(err.response?.data?.message ?? "Couldn't submit the request. Please try again.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <Dialog open={shift !== null} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
            <DialogTitle>Request time off</DialogTitle>

            <DialogContent>
                {shift && (
                    <Typography sx={{ mb: 2}}>
                        <strong>{shift.name}</strong> · {formatShiftWhen(shift)}
                        {shift.workstationName && <>  · {shift.workstationName}</>}
                    </Typography>
                )}

                {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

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
                <AppButton onClick={handleSubmit} disabled={saving}>
                    {saving ? "Submitting..." : "Submit request"}
                </AppButton>
            </DialogActions>
        </Dialog>
    );
}

export default TimeOffDialog;
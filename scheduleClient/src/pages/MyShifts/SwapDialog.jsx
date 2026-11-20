// "Trade Shift" pop-up

import { useEffect, useState } from "react";
import {
    Alert,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    MenuItem,
    Radio,
    RadioGroup,
    TextField,
    Typography,
} from "@mui/material";

import AppButton from "../../components/common/AppButton";
import {
    getEligiblePeers,
    getMyUpcomingShifts,
    submitSwapRequest,
} from "../../services/requestService";
import { formatShiftWhen } from "./shiftFormat";

const MAX_REASON_LENGTH = 300;

function SwapDialog({ assignment, onClose, onSaved }) {
    const open = assignment !== null;

    // Step 1: coworkers
    const [peers, setPeers] = useState([]);
    const [peerId, setPeerId] = useState("");

    // Step 2: chosen coworker's upcoming assignments
    const [peerAssignments, setPeerAssignments] = useState([]);
    const [targetAssignmentId, setTargetAssignmentId] = useState("");
    const [loadingPeerShifts, setLoadingPeerShifts] = useState(false);

    // Step 3: reason + submit
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    // load coworker list
    useEffect(() => {
        if (!open) return;
        getEligiblePeers().then(setPeers).catch((err) => setError(err.response?.data?.message ?? "Couldn't load coworkers."));
    }, [open]);

    // load chosen coworker's schedule whenever peerId changes
    useEffect(() => {
        if (!peerId) return;

        async function loadPeerShifts() {
            setLoadingPeerShifts(true);
            setTargetAssignmentId("");

            try {
                const start = new Date().toISOString();
                const end = new Date(Date.now() + 30 * 864e5).toISOString();

                // same endpoint as my shifts but with peer's id
                const data = await getMyUpcomingShifts(peerId, start, end);

                // only offer shifts manager has published
                const tradable = (data.assignments || []).filter((a) => a.shiftStatus === "published",);
                setPeerAssignments(tradable);
            } catch (err) {
                setError(err.response?.data?.message ?? "Couldn't load that coworker's shifts.");
            } finally {
                setLoadingPeerShifts(false);
            }
        }
        loadPeerShifts();
    }, [peerId]);

    async function handleSubmit() {
        setError(null);
        setSaving(true);
        try {
            const target = peerAssignments.find((a) => a.assignmentId === targetAssignmentId);

            await submitSwapRequest({
                targetWorkerId: peerId,
                requesterAssignment: {
                    shiftId: assignment.shiftId,
                    requirementId: assignment.requirementId,
                    assignmentId: assignment.assignmentId,
                },
                targetAssignment: {
                    shiftId: target.shiftId,
                    requirementId: target.requirementId,
                    assignmentId: target.assignmentId,
                },
                reason: reason.trim(),
            });

            onSaved();
        } catch (err) {
            setError(err.response?.data?.message ?? "Couldn't send the trade offer. Please try again.");
        } finally {
            setSaving(false);
        }
    }

    // Submit is only clickable once BOTH a coworker and one of their shifts are picked
    const canSubmit = Boolean(peerId && targetAssignmentId) && !saving;

    return (
        <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
            <DialogTitle>Trade shift</DialogTitle>

            <DialogContent>
                {assignment && (
                    <Typography sx={{ mb: 2 }}>
                        Giving up: <strong>{assignment.shiftName}</strong> - {formatShiftWhen(assignment)}
                        {assignment.workstationName && <> - {assignment.workstationName}</>}
                    </Typography>
                )}

                {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

                {/* Step 1: pick a coworker */}
                <TextField select label="Trade with" value={peerId} onChange={(e) => setPeerId(e.target.value)} fullWidth sx={{ mb: 2 }}>
                    {peers.map((peer) => (
                        <MenuItem key={peer._id} value={peer._id}>
                            {peer.name} ({peer.userID})
                        </MenuItem>
                    ))}
                </TextField>

                {/* Step 2: pick one of their shifts */}
                {loadingPeerShifts && <CircularProgress size={24} />}

                {peerId && !loadingPeerShifts && peerAssignments.length === 0 && (
                    <Typography color="textSecondary" sx={{ mb: 2 }}>
                        This coworker has no upcoming shifts to trade for.
                    </Typography>
                )}

                {peerAssignments.length > 0 && (
                    <>
                        <Typography variant="subtitle2" sx={{ mb: 1 }}>Take one of their shifts:</Typography>
                        <RadioGroup value={targetAssignmentId} onChange={(e) => setTargetAssignmentId(e.target.value)} sx={{ mb: 2 }}>
                            {peerAssignments.map((a) => (
                                <FormControlLabel
                                    key={a.assignmentId}
                                    value={a.assignmentId}
                                    control={<Radio />}
                                    label={
                                        <>
                                            <strong>{a.shiftName}</strong> - {formatShiftWhen(a)}
                                            {a.workstationName && <> - {a.workstationName}</>}
                                        </>
                                    }
                                />
                            ))}
                        </RadioGroup>
                    </>
                )}

                {/* Step 3: reason */}
                <TextField
                    label="Reason (optional)"
                    placeholder="e.g. Class conflict on Tuesday"
                    value={reason}
                    onChange={(e) => setReason(e.target.value.slice(0, MAX_REASON_LENGTH))}
                    multiline
                    minRows={2}
                    fullWidth
                    helperText={`${reason.length}/${MAX_REASON_LENGTH} - Your coworker must accept, then a mangager must approve.`}
                />
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button onClick={onClose} disabled={saving}>Cancel</Button>
                <AppButton onClick={handleSubmit} disabled={!canSubmit}>
                    {saving ? "Sending..." : "Send trade offer"}
                </AppButton>
            </DialogActions>
        </Dialog>
    )
}

export default SwapDialog;
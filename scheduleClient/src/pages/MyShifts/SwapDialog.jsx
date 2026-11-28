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
import { toast } from "react-toastify";

import AppButton from "../../components/common/AppButton";
import PageLoader from "../../components/common/PageLoader";
import {
    getEligiblePeers,
    getMyUpcomingShifts,
    submitSwapRequest,
} from "../../services/requestService";
import { formatShiftWhen } from "./shiftFormat";
import { getTradableShifts } from "./tradeEligibility";
import { getErrorMessage } from "../../utils/getErrorMessage";

const MAX_REASON_LENGTH = 300;

function SwapDialog({ assignment, myAssignments, onClose, onSaved }) {
    const open = assignment !== null;

    // Step 1: coworkers who have at least one shift I'm allowed to take.
    const [options, setOptions] = useState([]);
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [peerId, setPeerId] = useState("");

    // Step 2: which of their shifts I want
    const [targetAssignmentId, setTargetAssignmentId] = useState("");

    // Step 3: reason + submit
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState(null);

    // load ALL coworkers' schedules
    useEffect(() => {
        if (!open) return;

        async function loadOptions() {
            setLoadingOptions(true);
            setLoadError(null);

            try {
                const peers = await getEligiblePeers();

                const start = new Date().toISOString();
                const end = new Date(Date.now() + 30 * 864e5).toISOString();

                const results = await Promise.all(peers.map(async (peer) => {
                    try {
                        const data = await getMyUpcomingShifts(peer._id, start, end);
                        const tradableShifts = getTradableShifts(data.assignments || [], myAssignments, assignment);
                        return { peer, tradableShifts };
                    } catch {
                        return { peer, tradableShifts: [] };
                    }
                }),);

                setOptions(results.filter((option) => option.tradableShifts.length > 0));
            } catch (err) {
                console.error(err);
                setError(getErrorMessage(err, "Couldn't load coworkers."));
            } finally {
                setLoadingOptions(false);
            }
        }
        loadOptions();
    }, [open, assignment, myAssignments]);

    // chosen coworker's tradable shifts.

    const peerAssignments = options.find((o) => o.peer._id === peerId)?.tradableShifts ?? [];

    function handlePeerChange(e) {
        setPeerId(e.target.value);
        setTargetAssignmentId("");
    }

    async function handleSubmit() {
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

            toast.success("Trade offer sent. Waiting for coworker.");
            onSaved();
        } catch (err) {
            console.error(err);
            toast.error(getErrorMessage(err, "Couldn't send the trade offer. Please try again."));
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

                {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}

                {/* Step 1: pick a coworker */}
                {loadingOptions && <PageLoader minHeight={80} />}

                {!loadingOptions && !loadError && options.length === 0 && (
                    <Typography color="textSecondary" sx={{ mb: 2 }}>
                        None of your coworkers have shifts you can trade for right now.
                    </Typography>
                )}

                {!loadingOptions && options.length > 0 && (
                    <TextField select label="Trade with" value={peerId} onChange={handlePeerChange} fullWidth sx={{ mb: 2 }}>
                        {options.map(({ peer, tradableShifts }) => (
                            <MenuItem key={peer._id} value={peer._id}>
                                {peer.name} ({peer.userID}) - {tradableShifts.length} tradable {tradableShifts.length === 1 ? "shift" : "shifts"}
                            </MenuItem>
                        ))}
                    </TextField>
                )}

                {/* Step 2: pick one of their shifts */}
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
                <AppButton onClick={handleSubmit} disabled={!canSubmit} startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}>
                    {saving ? "Sending..." : "Send trade offer"}
                </AppButton>
            </DialogActions>
        </Dialog>
    )
}

export default SwapDialog;
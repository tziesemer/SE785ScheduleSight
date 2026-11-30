// "Trade offers for you" panel

import { useEffect, useMemo, useState } from "react";
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    Paper,
    Stack,
    Typography,
} from "@mui/material";
import { toast } from "react-toastify";

import AppButton from "../../components/common/AppButton";
import SlotText from "../../components/requests/SlotText";
import { respondToSwap } from "../../services/requestService";
import { describeRequest, idOf, loadShiftsForRequests, workerName } from "../../utils/requestDetails";
import { getErrorMessage } from "../../utils/getErrorMessage";

function IncomingTradeOffers({ requests, profileId, onResponded }) {
    const offers = useMemo(() => requests.filter(
        (r) => r.requestType === "swap" && r.status === "peer_pending" && idOf(r.targetWorkerId) === idOf(profileId),
    ), [requests, profileId],);

    const [shiftsById, setShiftsById] = useState({});
    const [loadingShifts, setLoadingShifts] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [confirmDecline, setConfirmDecline] = useState(null);

    useEffect(() => {
        if (offers.length === 0) return;
        let cancelled = false;

        async function load() {
            setLoadingShifts(true);
            const map = await loadShiftsForRequests(offers);
            if (cancelled) return;
            setShiftsById(map);
            setLoadingShifts(false);
        }
        load();

        return () => cancelled = true;
    }, [offers]);

        async function respond(request, action) {
        setBusyId(request._id);
        try {
            await respondToSwap(request._id, action);
            toast.success(
                action === "accept"
                    ? "Trade accepted. Waiting for manager approval."
                    : "Trade offer declined.",
            );
            onResponded();
        } catch (err) {
            console.error(err);
            toast.error(getErrorMessage(err, "Couldn't respond to the trade offer. Please try again."));
        } finally {
            setBusyId(null);
            setConfirmDecline(null);
        }
    }

    if (offers.length === 0) return (null);

    return (
        <Box sx={{ mb: 3 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
                Trade offers for you ({offers.length})
            </Typography>

            {loadingShifts && <CircularProgress size={24} sx={{ mb: 2 }} />}

            <Stack spacing={2}>
                {offers.map((offer) => {
                    const { requesterSlot, targetSlot } = describeRequest(offer, shiftsById);
                    const busy = busyId === offer._id;

                    return (
                        <Paper key={offer._id} sx={{ p: 2.5 }}>
                            <Typography sx={{ mb: 1 }}>
                                <strong>{workerName(offer.requesterWorkerId)}</strong> wants to trade shifts with you.
                            </Typography>

                            <Typography variant="body2" color="textSecondary">You would take:</Typography>
                            <Box sx={{ mb: 1}}><SlotText slot={requesterSlot} /></Box>
                            
                            <Typography variant="body2" color="textSecondary">You would give up:</Typography>
                            <Box sx={{ mb: 1}}><SlotText slot={targetSlot} /></Box>

                            {offer.reason && (
                                <Typography variant="body2" sx={{ fontStyle: "italic", mb: 1 }}>
                                    "{offer.reason}"
                                </Typography>
                            )}

                            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                                <Button color="error" disabled={busy} onClick={() => setConfirmDecline(offer)}>
                                    Decline
                                </Button>
                                <AppButton disabled={busy} onClick={() => respond(offer, "accept")} startIcon={busy ? <CircularProgress size={16} color="inherit" /> : null}>
                                    {busy ? "Saving..." : "Accept trade"}
                                </AppButton>
                            </Box>
                        </Paper>
                    );
                })}
            </Stack>

            <Dialog open={confirmDecline !== null} onClose={busyId ? undefined : () => setConfirmDecline(null)}>
                <DialogTitle>Decline this trade?</DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        {workerName(confirmDecline?.requesterWorkerId)} will be notified that you declined.
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setConfirmDecline(null)} disabled={Boolean(busyId)}>Keep offer</Button>
                    <AppButton color="error" disabled={Boolean(busyId)} onClick={() => respond(confirmDecline, "decline")} startIcon={busyId ? <CircularProgress size={16} color="inherit" /> : null}>
                        {busyId ? "Declining..." : "Decline"}
                    </AppButton>
                </DialogActions>
            </Dialog>
        </Box>
    );
}

export default IncomingTradeOffers;
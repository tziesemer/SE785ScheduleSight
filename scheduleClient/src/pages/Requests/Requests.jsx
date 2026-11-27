// Manager/Admin page: review shift trades and time-off requests.

import { useEffect, useState } from "react";
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    MenuItem,
    Paper,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Tabs,
    TextField,
    Typography,
} from "@mui/material";
import { toast } from "react-toastify";

import Layout from "../../components/Layout/Layout";
import AppButton from "../../components/common/AppButton";
import PageLoader from "../../components/common/PageLoader";
import SlotText from "../../components/requests/SlotText";
import { getRequests, reviewRequest } from "../../services/requestService";
import { describeRequest, loadShiftsForRequests, workerName } from "../../utils/requestDetails";
import { getErrorMessage } from "../../utils/getErrorMessage";

// Each tab maps to one backend status
const TABS = [
    { label: "Needs review", status: "pending" },
    { label: "Waiting on coworker", status: "peer_pending" },
    { label: "Approved", status: "approved" },
    { label: "Declined", status: "rejected" },
];

const TYPE_LABEL = { swap: "Trade", time_off: "Drop / Time off" };
const MAX_NOTE_LENGTH = 300;

function Requests() {
    const [tab, setTab] = useState(0);
    const [type, setType] = useState("");

    const [requests, setRequests] = useState([]);
    const [shiftsById, setShiftsById] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const [busyId, setBusyId] = useState(null);
    const [declining, setDeclining] = useState(null);
    const [declineNote, setDeclineNote] = useState("");

    const [reloadKey, setReloadKey] = useState(0);
    const reload = () => setReloadKey((k) => k + 1);

    const status = TABS[tab].status;
    const isReviewTab = status === "pending";

    useEffect(() => {
        let cancelled = false;

        async function load() {
            setLoading(true);
            setError(null);
            try {
                const data = await getRequests({ status, type: type || undefined });
                const shifts = await loadShiftsForRequests(data);
                if (cancelled) return;
                setRequests(data);
                setShiftsById(shifts);
            } catch (err) {
                console.error(err);
                if (!cancelled) setError(getErrorMessage(err, "Couldn't load requests."));
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        load();

        return () => cancelled = true;
    }, [status, type, reloadKey]);

    async function review(request, decision, note) {
        setBusyId(request._id);
        try {
            await reviewRequest(request._id, decision, note || undefined);
            toast.success(decision === "approve" ? "Request approved. Schedule updated." : "Request declined.");
            setDeclining(null);
            setDeclineNote("");
            reload();
        } catch (err) {
            console.error(err);
            toast.error(getErrorMessage(err, "Couldn't save your decision."));
        } finally {
            setBusyId(null);
        }
    }

    function openDecline(request) {
        setDeclineNote("");
        setDeclining(request);
    }

    return (
        <Layout>
            <Box sx={{ px: 5, py: 3, textAlign: "left" }}>
                <Typography variant="h3" component="h1" sx={{ fontWeight: 700, fontSize: 42, mb: 1 }}>
                    Requests
                </Typography>
                <Typography color="textSecondary" sx={{ mb: 3 }}>
                    Approve or decline shift trades and drop / time-off requests.
                </Typography>

                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2, gap: 2 }}>
                    <Tabs value={tab} onChange={(e, value) => setTab(value)}>
                        {TABS.map((t) => <Tab key={t.status} label={t.label} />)}
                    </Tabs>

                    <TextField select size="small" label="Type" value={type} onChange={(e) => setType(e.target.value)} sx={{ minWidth: 180 }}>
                        <MenuItem value="">All types</MenuItem>
                        <MenuItem value="swap">Trades</MenuItem>
                        <MenuItem value="time_off">Drop / Time off</MenuItem>
                    </TextField>
                </Box>

                {loading && <PageLoader />}
                {!loading && error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

                {!loading && !error && (
                    <TableContainer component={Paper} sx={{ p: 2.5 }}>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Type</TableCell>
                                    <TableCell>Worker(s)</TableCell>
                                    <TableCell>Shift(s)</TableCell>
                                    <TableCell>Reason</TableCell>
                                    <TableCell>Submitted</TableCell>
                                    <TableCell align="right">{isReviewTab ? "Actions" : "Notes"}</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {requests.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={6}>No requests here.</TableCell>
                                    </TableRow>
                                )}

                                {requests.map((request) => {
                                    const { requesterSlot, targetSlot } = describeRequest(request, shiftsById);
                                    const isSwap = request.requestType === "swap";
                                    const busy = busyId === request._id;

                                    return (
                                        <TableRow key={request._id}>
                                            <TableCell>
                                                <Chip
                                                    size="small"
                                                    label={TYPE_LABEL[request.requestType] ?? request.requestType}
                                                    color={isSwap ? "info" : "default"}
                                                />
                                            </TableCell>

                                            <TableCell>
                                                {workerName(request.requesterWorkerId)}
                                                {isSwap && <> ⇄ {workerName(request.targetWorkerId)}</>}
                                            </TableCell>

                                            <TableCell>
                                                {isSwap ? (
                                                    <>
                                                        <Typography variant="caption" color="textSecondary" component="div">
                                                            {workerName(request.requesterWorkerId)} gives up:
                                                        </Typography>
                                                        <SlotText slot={requesterSlot} />
                                                        <Typography variant="caption" color="textSecondary" component="div" sx={{ mt: 1 }}>
                                                            {workerName(request.targetWorkerId)} gives up:
                                                        </Typography>
                                                        <SlotText slot={targetSlot} />
                                                    </>
                                                ) : (
                                                    <SlotText slot={requesterSlot} />
                                                )}
                                            </TableCell>

                                            <TableCell>{request.reason || "-"}</TableCell>

                                            <TableCell>
                                                {request.createdAt ? new Date(request.createdAt).toLocaleDateString() : "-"}
                                            </TableCell>

                                            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                                                {isReviewTab ? (
                                                    <>
                                                        <Button color="error" disabled={busy} onClick={() => openDecline(request)} sx={{ mr: 1 }}>
                                                            Decline
                                                        </Button>
                                                        <AppButton disabled={busy} onClick={() => review(request, "approve")} startIcon={busy ? <CircularProgress size={16} color="inherit" /> : null}>
                                                            {busy ? "Saving..." : "Approve"}
                                                        </AppButton>
                                                    </>
                                                ) : (
                                                    request.managerNotes || "-"
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </Box>

            <Dialog open={declining !== null} onClose={busyId ? undefined : () => setDeclining(null)} fullWidth maxWidth="sm">
                <DialogTitle>Decline request</DialogTitle>
                <DialogContent>
                    <TextField
                        label="Reason (optional)"
                        placeholder="e.g. Not enough trained staff on that shift"
                        value={declineNote}
                        onChange={(e) => setDeclineNote(e.target.value.slice(0, MAX_NOTE_LENGTH))}
                        multiline
                        minRows={3}
                        fullWidth
                        sx={{ mt: 1 }}
                        helperText={`${declineNote.length}/${MAX_NOTE_LENGTH} - The worker(s) will see this.`}
                    />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setDeclining(null)} disabled={Boolean(busyId)}>Cancel</Button>
                    <AppButton color="error" disabled={Boolean(busyId)} onClick={() => review(declining, "reject", declineNote.trim())} startIcon={busyId ? <CircularProgress size={16} color="inherit" /> : null}>
                        {busyId ? "Declining..." : "Decline request"}
                    </AppButton>
                </DialogActions>
            </Dialog>
        </Layout>
    );
}

export default Requests;
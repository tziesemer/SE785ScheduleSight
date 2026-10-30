// Worker home page: their upcoming shifts, each with a "Request Time Off" button

import { useEffect, useState } from "react";
import {
    Alert,
    Box,
    Chip,
    CircularProgress,
    Paper,
    Snackbar,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography,
} from "@mui/material";

import Layout from "../../components/Layout/Layout";
import AppButton from "../../components/common/AppButton";
import useAuthStore from "../../store/authStore";
import { getMyRequests, getMyUpcomingShifts } from "../../services/requestService";
import TimeOffDialog from "./TimeOffDialog";
import { formatShiftWhen } from "./shiftFormat";

const STATUS_CHIP = {
    pending: { label: "Time off pending", color: "warning" },
    approved: { label: "Time off approved", color: "success" },
    rejected: { label: "Time off declined", color: "error" },
};

function MyShifts() {
    const account = useAuthStore((state) => state.account);
    const profileId = account?.profile?._id ?? account?.profile;
    const firstName = account?.profile?.name?.split(" ")[0];

    const [shifts, setShifts] = useState([]);
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // The shift whose dialog is open (null means no dialog is open)
    const [timeOffShift, setTimeOffShift] = useState(null);
    const [toast, setToast] = useState(null);

    const [reloadKey, setReloadKey] = useState(0);
    const reload = () => setReloadKey((k) => k + 1);

    useEffect(() => {
        async function load() {
            setLoading(true);
            setError(null);
            try {
                const [shiftData, requestData] = await Promise.all([
                    getMyUpcomingShifts(profileId),
                    getMyRequests(),
                ]);
                setShifts(shiftData);
                setRequests(requestData);
            } catch (err) {
                setError(err.response?.data?.message ?? "Couldn't load your shifts.");
            } finally {
                setLoading(false);
            }
        }
        load();
    }, [profileId, reloadKey]);

    // Returns the newest time-off request for a shfit, if there is one
    function requestFor(shiftId) {
        return requests.filter((r) => r.requestType === "time_off" && r.shiftId === shiftId).at(-1);
    }

    function handleSaved() {
        setTimeOffShift(null);
        setToast("Time-off request sent to your manager.");
        reload();
    }

    return (
        <Layout>
            <Box sx={{ px: 5, py: 3, textAlign: "left" }}>
                <Typography variant="h3" component="h1" sx={{ fontWeight: 700, fontSize: 42, color: "text.primary", mb: 1 }}>
                    My Shifts
                </Typography>
                <Typography color="textSecondary" sx={{ mb: 3 }}>
                    {firstName ? `Hi ${firstName}, here` : "Here"} are your upcoming shifts.
                </Typography>

                {loading && <CircularProgress />}
                {error && <Alert severity="error" sx={{ mb: 2}}>{error}</Alert>}

                {!loading && !error && (
                    <TableContainer component={Paper} sx={{ p: 2.5 }}>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Shift</TableCell>
                                    <TableCell>When</TableCell>
                                    <TableCell>Station</TableCell>
                                    <TableCell align="right">Actions</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {shifts.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={4}>You have no upcoming shifts.</TableCell>
                                    </TableRow>
                                )}

                                {shifts.map((shift) => {
                                    const request = requestFor(shift._id);
                                    const chip = request && STATUS_CHIP[request.status];
                                    const canRequest = !request || request.status === "rejected";

                                    return (
                                        <TableRow key={shift._id}>
                                            <TableCell>{shift.name}</TableCell>
                                            <TableCell>{formatShiftWhen(shift)}</TableCell>
                                            <TableCell>{shift.workstationName ?? "-"}</TableCell>
                                            <TableCell align="right">
                                                {chip && <Chip label={chip.label} color={chip.color} size="small" sx={{ mr: canRequest ? 1 : 0 }} />}
                                                {canRequest && (
                                                    <AppButton onClick={() => setTimeOffShift(shift)}>
                                                        Request Time Off
                                                    </AppButton>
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

            <TimeOffDialog
                key={timeOffShift?._id ?? "closed"}
                shift={timeOffShift}
                onClose={() => setTimeOffShift(null)}
                onSaved={handleSaved}
            />

            <Snackbar
                open={toast !== null}
                autoHideDuration={4000}
                onClose={() => setToast(null)}
                message={toast}
            />
        </Layout>
    );
}

export default MyShifts;
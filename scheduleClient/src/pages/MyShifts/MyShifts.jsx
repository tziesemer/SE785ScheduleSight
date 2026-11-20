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
import SwapDialog from "./SwapDialog";
import { formatShiftWhen } from "./shiftFormat";

const STATUS_CHIP = {
    time_off: {
        pending: { label: "Drop pending", color: "warning" },
        approved: { label: "Drop approved", color: "success" },
        rejected: { label: "Drop declined", color: "error" },
    },
    swap: {
        peer_pending: { label: "Waiting on coworker", color: "info" },
        pending: { label: "Trade awaiting manager", color: "warning" },
        approved: { label: "Traded", color: "success" },
        rejected: { label: "Trade declined", color: "error" },
    },
};

const OPEN_STATUSES = ["peer_pending", "pending"];

const idOf = (value) => String(value?._id ?? value ?? "");

function MyShifts() {
    const account = useAuthStore((state) => state.account);
    const profileId = account?.profile?._id ?? account?.profile;
    const firstName = account?.profile?.name?.split(" ")[0];

    const [schedule, setSchedule] = useState(null);
    const [shifts, setShifts] = useState([]);
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // The assignment whose dialog is open (null means no dialog is open)
    const [timeOffShift, setTimeOffShift] = useState(null);
    const [swapAssignment, setSwapAssignment] = useState(null);
    const [toast, setToast] = useState(null);

    const [reloadKey, setReloadKey] = useState(0);
    const reload = () => setReloadKey((k) => k + 1);
    const start = new Date();
    start.setDate(start.getDate() - 7);
    const end = new Date();
    end.setDate(end.getDate() + 30);
    useEffect(() => {
        async function load() {
            setLoading(true);
            setError(null);
            try {
                const [shiftData, requestData] = await Promise.all([
                    getMyUpcomingShifts(profileId, start.toISOString(), end.toISOString()),
                    getMyRequests(),
                ]);
                setSchedule(shiftData);
                setShifts(shiftData.shifts || []);
                setRequests(requestData);
            } catch (err) {
                setError(err.response?.data?.message ?? "Couldn't load your shifts.");
            } finally {
                setLoading(false);
            }
        }
        load();
    }, [profileId, reloadKey]);

    // Returns the newest request that involves this assignment
    function requestFor(assignmentId) {
        return requests.find(
            (r) =>
                r.status !== "cancelled" &&
                r.affectedAssignmentIds?.some(
                    (a) => idOf(a.assignmentId) === assignmentId || idOf(a.targetAssignmentId) === assignmentId,
                ),
        );
    }

    function handleTimeOffSaved() {
        setTimeOffShift(null);
        setToast("Drop request sent to your manager.");
        reload();
    }

    function handleSwapSaved() {
        setSwapAssignment(null);
        setToast("Trade offer sent. Waiting for your coworker to accept.");
        reload();
    }

    return (
      <Layout>
        <Box sx={{ px: 5, py: 3, textAlign: "left" }}>
          <Typography
            variant="h3"
            component="h1"
            sx={{ fontWeight: 700, fontSize: 42, color: "text.primary", mb: 1 }}
          >
            My Shifts
          </Typography>
          <Typography color="textSecondary" sx={{ mb: 3 }}>
            {firstName ? `Hi ${firstName}, here` : "Here"} are your upcoming
            shifts.
          </Typography>
          {schedule && (
            <Box
              sx={{
                display: "flex",
                gap: 2,
                mb: 3,
              }}
            >
              <Paper
                sx={{
                  p: 2,
                  minWidth: 200,
                }}
              >
                <Typography variant="body2">Scheduled Hours</Typography>

                <Typography variant="h4" fontWeight={700}>
                  {schedule.totalScheduledHours}
                </Typography>
              </Paper>

              <Paper
                sx={{
                  p: 2,
                  minWidth: 200,
                }}
              >
                <Typography variant="body2">Upcoming Assignments</Typography>

                <Typography variant="h4" fontWeight={700}>
                  {schedule.assignments?.length || 0}
                </Typography>
              </Paper>
            </Box>
          )}
          {loading && <CircularProgress />}
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {!loading && !error && (
            <TableContainer component={Paper} sx={{ p: 2.5 }}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Workstation</TableCell>
                    <TableCell>Shift</TableCell>
                    <TableCell>Date / Time</TableCell>
                    <TableCell>Hours</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(!schedule?.assignments ||
                    schedule.assignments.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={5}>
                        You have no upcoming shifts.
                      </TableCell>
                    </TableRow>
                  )}

                  {schedule?.assignments?.map((assignment) => {
                    const request = requestFor(assignment.assignmentId);
                    let chip = request && STATUS_CHIP[request.requestType]?.[request.status];

                    // If a coworker offered ME a trade for this shift, say so instead
                    if (request?.status === "peer_pending" && idOf(request.targetWorkerId) === idOf(profileId)) {
                      chip = { label: "Trade offer received", color: "info" };
                    }

                    // Only one open request per shift at a time
                    const canRequest = !request || !OPEN_STATUSES.includes(request.status);

                    return (
                      <TableRow key={assignment.assignmentId}>
                        <TableCell>{assignment.workstationName}</TableCell>

                        <TableCell>{assignment.shiftName}</TableCell>

                        <TableCell>
                          {new Date(assignment.startsAt).toLocaleDateString()}{" "}
                          {new Date(assignment.startsAt).toLocaleTimeString(
                            [],
                            {
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}
                          {" - "}
                          {new Date(assignment.endsAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </TableCell>

                        <TableCell>
                          {(assignment.scheduledMinutes / 60).toFixed(1)}
                        </TableCell>

                        <TableCell align="right">
                          {chip && (
                            <Chip
                              label={chip.label}
                              color={chip.color}
                              size="small"
                              sx={{
                                mr: canRequest ? 1 : 0,
                              }}
                            />
                          )}

                          {canRequest && (
                            <>
                              <AppButton
                                onClick={() => setSwapAssignment(assignment)}
                                sx={{ mr: 1 }}
                              >
                                Trade
                              </AppButton>
                              <AppButton
                                onClick={() => setTimeOffShift(assignment)}
                              >
                                Drop / Time Off
                              </AppButton>
                            </>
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
          key={timeOffShift?.assignmentId ?? "closed"}
          assignment={timeOffShift}
          onClose={() => setTimeOffShift(null)}
          onSaved={handleTimeOffSaved}
        />

        <SwapDialog
          key={swapAssignment?.assignmentId ?? "closed"}
          assignment={swapAssignment}
          onClose={() => setSwapAssignment(null)}
          onSaved={handleSwapSaved}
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
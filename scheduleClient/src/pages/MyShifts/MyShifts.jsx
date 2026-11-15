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

    const [schedule, setSchedule] = useState(null);
    const [shifts, setShifts] = useState([]);
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // The shift whose dialog is open (null means no dialog is open)
    const [timeOffShift, setTimeOffShift] = useState(null);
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
                    const request = requestFor(assignment.shiftId);
                    const chip = request && STATUS_CHIP[request.status];
                    const canRequest =
                      !request || request.status === "rejected";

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
                            <AppButton
                              onClick={() => setTimeOffShift(assignment)}
                            >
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
// Manager's "Workers" roster: covers DASH-1 to DASH-4, PROFILE-1, PROFILE-2
// and PROFILE-5 in the requirements doc. Uses the /api/workers endpoints.

import { use, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { FiEdit2, FiTrash2, FiChevronLeft, FiChevronRight } from "react-icons/fi"; // same icon set as Workstations
import { toast } from "react-toastify";

import Layout from "../../components/Layout/Layout";
import AppButton from "../../components/common/AppButton";
import PageLoader from "../../components/common/PageLoader";
import WorkerFormDialog from "./WorkerFormDialog";
import { getWorkers, deleteWorker, getWorkersWithWindow } from "../../services/workerService";
import { getHoursStatus, getProjectedHours, getWeekRange } from "../../utils/workerHours";
import { getErrorMessage } from "../../utils/getErrorMessage";

const DESIGNATIONS = ["Full-time", "Part-time", "Volunteer"];
const HOURS_FILTERS = [
  { value: "", label: "All" },
  { value: "attention", label: "Needs attention" },
  { value: "over", label: "Over max" },
  { value: "under", label: "Under min" },
];

function formatUtcDate(iso) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function WeekHoursCell({ worker }) {
  const worked = Number(worker.workedHours ?? 0);
  const upcoming = Number(worker.currentScheduledHours ?? 0);
  const total = getProjectedHours(worker);
  const max = Number(worker.weeklyMaxHours) || 0;
  const status = getHoursStatus(worker);

  const toPercent = (hours) => (max > 0 ? Math.min(100, (hours / max) * 100) : 0);
  const barColor = status === "over" ? "error" : status === "under" ? "warning" : "success";

  return (
    <Box sx={{ minWidth: 200 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.75 }}>
        <Typography variant="body2">
          <strong>{total}</strong> / {worker.weeklyMinHours}-{worker.weeklyMaxHours} hrs
        </Typography>
        {status === "over" && <Chip label="Over max" color="error" size="small" />}
        {status === "under" && <Chip label="Under min" color="warning" size="small" />}
      </Box>

      <Tooltip title={`${worked} worked + ${upcoming} upcoming of ${max} max`}>
        <LinearProgress
          variant="buffer"
          value={toPercent(worked)}
          valueBuffer={toPercent(total)}
          color={barColor}
          sx={{
            height: 8,
            borderRadius: 4,
            backgroundColor: "action.hover",
            "& .MuiLinearProgress-dashed": { display: "none" },
          }}
        />
      </Tooltip>
    </Box>
  );
}

function Workers() {
  const navigate = useNavigate();

  // --- list state ---
  const [workers, setWorkers] = useState([]);
  const [scheduleWindow, setScheduleWindow] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [designation, setDesignation] = useState("");
  const [hoursFilter, setHoursFilter] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);
  const [deletingId, setDeletingId] = useState(null);

  // Bumping this number forces the useEffect below to run again,
  // which re-fetches the list after an add / edit / delete.
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  // --- dialog state ---
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState(null); // null = "Add" mode

  // --- load data whenever a filter changes (or ask for a reload) ---
  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = { search, designation };

        if (weekOffset !==0) {
          const { start, end } = getWeekRange(weekOffset);
          params.start = start;
          params.end = end;
        }

        const data = await getWorkersWithWindow(params);
        setWorkers(data.workers);
        setScheduleWindow(data.scheduleWindow);
      } catch (err) {
        console.error(err);
        setError(getErrorMessage(err, "Couldn't load workers."));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [search, designation, weekOffset, reloadKey]);

  const visibleWorkers = workers.filter((workers) => {
    if (!hoursFilter) return true;
    const status = getHoursStatus(worker);
    if (hoursFilter === "attention") return status !== "ok";
    return status === hoursFilter;
  });

  const weekLabel = scheduleWindow ? `${formatUtcDate(scheduleWindow.weekStart)} - ${formatUtcDate(scheduleWindow.end)}` : "";

  const weekTitle = weekOffset === 0 ? "This week" : weekOffset === -1 ? "Last week" : weekOffset === 1 ? "Next week" : "Week of";

  // --- handlers ---
  function openAddDialog() {
    setEditingWorker(null);
    setDialogOpen(true);
  }

  function openEditDialog(worker) {
    setEditingWorker(worker);
    setDialogOpen(true);
  }

  async function handleDelete(worker) {
    const confirmDelete = window.confirm(`Delete ${worker.name}?`);

    if (!confirmDelete) {
      return;
    }

    setDeletingId(worker._id);
    try {
      await deleteWorker(worker._id);
      toast.success(`${worker.name} deleted.`);
      reload();
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, "Couldn't delete worker. Please try again."));
    } finally {
      setDeletingId(null);
    }
  }

  function handleSaved() {
    setDialogOpen(false);
    reload();
  }

  return (
    <Layout>
      <Box sx={{ px: 5, py: 3, textAlign: "left" }}>
        {/* --- header: same layout as Workstations' .page-header --- */}
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3 }}>
          <Typography variant="h3" component="h1" sx={{ fontWeight: 700, fontSize: 42, color: "text.primary" }}>
            Workers
          </Typography>
          <AppButton onClick={openAddDialog}>+ Add Worker</AppButton>
        </Box>

        {/* --- filters + week picker --- */}
        <Box sx={{ display: "flex", gap: 2, mb: 3, alignItems: "center", flexWrap: "wrap" }}>
          <TextField
            label="Search by name, email, or employee ID number"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            size="small"
            sx={{ minWidth: 280, bgcolor: "background.paper" }}
          />

          <TextField
            select
            label="Designation"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            size="small"
            sx={{ minWidth: 160, bgcolor: "background.paper" }}
          >
            <MenuItem value="">All</MenuItem>
            {DESIGNATIONS.map((option) => (
              <MenuItem key={option} value={option}>{option}</MenuItem>
            ))}
          </TextField>

          <TextField
            select
            label="Hours status"
            value={hoursFilter}
            onChange={(e) => setHoursFilter(e.target.value)}
            size="small"
            sx={{ minWidth: 170, bgcolor: "background.paper" }}
          >
            {HOURS_FILTERS.map((option) => (
              <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
            ))}
          </TextField>

          {/* week picker, pushed to the right */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, ml: "auto" }}>
            <Tooltip title="Previous week">
              <IconButton size="small" onClick={() => setWeekOffset((w) => w - 1)}>
                <FiChevronLeft />
              </IconButton>
            </Tooltip>

            <Box sx={{ textAlign: "center", minWidth: 130 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{weekTitle}</Typography>
              <Typography variant="caption" color="text.secondary">{weekLabel}</Typography>
            </Box>

            <Tooltip title="Next week">
              <IconButton size="small" onClick={() => setWeekOffset((w) => w + 1)}>
                <FiChevronRight />
              </IconButton>
            </Tooltip>

            {weekOffset !== 0 && (
              <AppButton variant="text" size="small" onClick={() => setWeekOffset(0)}>
                Today
              </AppButton>
            )}
          </Box>
        </Box>

        {/* --- results --- */}
        {loading && <PageLoader />}
        {!loading && error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {!loading && !error && (
          <TableContainer component={Paper} sx={{ p: 2.5 }}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Designation</TableCell>
                  <TableCell>
                    <Tooltip title="Hours from shifts marked complete">
                      <span>Worked</span>
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    <Tooltip title="Scheduled hours still ahead in this week">
                      <span>Upcoming</span>
                    </Tooltip>
                  </TableCell>
                  <TableCell>Week total</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {visibleWorkers.map((worker) => (
                  <TableRow
                    key={worker._id}
                    hover
                    sx={{ cursor: "pointer" }}
                    onClick={() => navigate(`/workers/${worker._id}`)}
                  >
                    <TableCell>
                      <Typography variant="body2">{worker.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{worker.userID}</Typography>
                    </TableCell>
                    <TableCell>{worker.designation}</TableCell>
                    <TableCell>{worker.workedHours ?? 0} hrs</TableCell>
                    <TableCell>{worker.currentScheduledHours ?? 0} hrs</TableCell>
                    <TableCell>
                      <WeekHoursCell worker={worker} />
                    </TableCell>

                    <TableCell align="right">
                      <Tooltip title="Edit">
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditDialog(worker);
                          }}
                        >
                          <FiEdit2 />
                        </IconButton>
                      </Tooltip>

                      <Tooltip title="Delete">
                        <span onClick={(e) => e.stopPropagation()}>
                          <IconButton size="small" color="error" disabled={deletingId === worker._id} onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(worker);
                          }}>
                            {deletingId === worker._id ? <CircularProgress size={16} /> : <FiTrash2 />} 
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}

                {visibleWorkers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} align="center">
                      No workers match these filters.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {dialogOpen && (
          <WorkerFormDialog
            worker={editingWorker}
            onClose={() => setDialogOpen(false)}
            onSaved={handleSaved}
          />
        )}
      </Box>
    </Layout>
  );
}

export default Workers;
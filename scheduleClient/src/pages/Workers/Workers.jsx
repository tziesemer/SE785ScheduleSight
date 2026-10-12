// Manager's "Workers" roster: covers DASH-1 to DASH-4, PROFILE-1, PROFILE-2
// and PROFILE-5 in the requirements doc. Uses the /api/workers endpoints.

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Chip,
  CircularProgress,
  IconButton,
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
import { FiEdit2, FiTrash2 } from "react-icons/fi"; // same icon set as Workstations

import Layout from "../../components/Layout/Layout";
import AppButton from "../../components/common/AppButton";
import WorkerFormDialog from "./WorkerFormDialog";
import { getWorkers, deleteWorker } from "../../services/workerService";

const DESIGNATIONS = ["Full-time", "Part-time", "Volunteer"];

// Returns "under", "over", or "ok" for a worker's scheduled hours (DASH-4).
function getHoursStatus(worker) {
  const hours = worker.currentScheduledHours;
  if (hours > worker.weeklyMaxHours) return "over";
  if (hours < worker.weeklyMinHours) return "under";
  return "ok";
}

function Workers() {
  const navigate = useNavigate();

  // --- list state ---
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [designation, setDesignation] = useState("");

  // Bumping this number forces the useEffect below to run again,
  // which re-fetches the list after an add / edit / delete.
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  // --- dialog state ---
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState(null); // null = "Add" mode

  // --- load data whenever a filter changes (or we ask for a reload) ---
  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await getWorkers({ search, designation });
        setWorkers(data);
      } catch (err) {
        console.error(err);
        setError("Couldn't load workers.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [search, designation, reloadKey]);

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

    try {
      await deleteWorker(worker._id);
      reload();
    } catch (err) {
      console.error(err);
      setError("Couldn't delete worker.");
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

        {/* --- filters --- */}
        <Box sx={{ display: "flex", gap: 2, mb: 3 }}>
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
        </Box>

        {/* --- results --- */}
        {loading && <CircularProgress />}
        {error && <Typography color="error" sx={{ mb: 2 }}>{error}</Typography>}

        {!loading && (
          <TableContainer component={Paper} sx={{ p: 2.5 }}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Designation</TableCell>
                  <TableCell>Weekly range</TableCell>
                  <TableCell>Scheduled</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {workers.map((worker) => (
                  <TableRow
                    key={worker._id}
                    hover
                    sx={{ cursor: "pointer" }}
                    // Clicking the row opens the full profile (PROFILE-5).
                    // /workers/:id doesn't exist yet; that's a later screen.
                    onClick={() => navigate(`/workers/${worker._id}`)}
                  >
                    <TableCell>{worker.name}</TableCell>
                    <TableCell>{worker.designation}</TableCell>
                    <TableCell>{worker.weeklyMinHours}-{worker.weeklyMaxHours} hours</TableCell>

                    <TableCell>
                      {worker.currentScheduledHours} hrs
                      {getHoursStatus(worker) === "over" && <Chip label="Over max" color="error" size="small" sx={{ ml: 1 }} />}
                      {getHoursStatus(worker) === "under" && <Chip label="Under min" color="warning" size="small" sx={{ ml: 1 }} />}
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
                        <IconButton
                          size="small"
                          color="error"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(worker);
                          }}
                        >
                          <FiTrash2 />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}

                {workers.length === 0 && (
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
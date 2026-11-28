// Manager's "Workers" roster: covers DASH-1 to DASH-4, PROFILE-1, PROFILE-2
// and PROFILE-5 in the requirements doc. Uses the /api/workers endpoints.

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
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
import { toast } from "react-toastify";

import Layout from "../../components/Layout/Layout";
import AppButton from "../../components/common/AppButton";
import PageLoader from "../../components/common/PageLoader";
import WorkerFormDialog from "./WorkerFormDialog";
import { getWorkers, deleteWorker } from "../../services/workerService";
import { getHoursStatus } from "../../utils/workerHours";
import { getErrorMessage } from "../../utils/getErrorMessage";

const DESIGNATIONS = ["Full-time", "Part-time", "Volunteer"];

function Workers() {
  const navigate = useNavigate();

  // --- list state ---
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [designation, setDesignation] = useState("");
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
        const data = await getWorkers({ search, designation });
        setWorkers(data);
      } catch (err) {
        console.error(err);
        setError(getErrorMessage(err, "Couldn't load workers."));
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
        {loading && <PageLoader />}
        {!loading && error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {!loading && !error && (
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
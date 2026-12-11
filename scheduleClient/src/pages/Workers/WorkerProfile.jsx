// Manager's single-worker profile page (PROFILE-5): /workers/:id
// Reached by clicking a row in the Workers table. Shows one worker's full
// profile and lets the manager edit or delete them without navigating back.
//
// Data: GET /api/workers/:id  ->  getWorkerById(id) in workerService.js

import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Paper,
  Typography,
} from "@mui/material";
import { FiArrowLeft, FiEdit2, FiTrash2 } from "react-icons/fi";
import { toast } from "react-toastify";

import Layout from "../../components/Layout/Layout";
import AppButton from "../../components/common/AppButton";
import PageLoader from "../../components/common/PageLoader";
import WorkerFormDialog from "./WorkerFormDialog";
import { getWorkerById, deleteWorker } from "../../services/workerService";
import { getHoursStatus, getProjectedHours } from "../../utils/workerHours";
import { getErrorMessage } from "../../utils/getErrorMessage";

// One "label: value" line. Used in every section, so it lives in one place.
function InfoRow({ label, children }) {
  return (
    <Box sx={{ display: "flex", py: 1 }}>
      <Typography sx={{ width: 200, color: "text.secondary", fontWeight: 600 }}>
        {label}
      </Typography>
      <Typography component="div">{children}</Typography>
    </Box>
  );
}

// A white card with a heading, so each group of fields looks the same.
function Section({ title, children }) {
  return (
    <Paper sx={{ p: 3, mb: 3 }}>
      <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
        {title}
      </Typography>
      <Divider sx={{ mb: 1 }} />
      {children}
    </Paper>
  );
}

function WorkerProfile() {
  // The ":id" in the URL /workers/:id arrives here.
  const { id } = useParams();
  const navigate = useNavigate();

  const [worker, setWorker] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Same reload trick as Workers.jsx: bump the number to fetch again.
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  // --- load the worker whenever the id in the URL changes (or reload) ---
  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await getWorkerById(id);
        setWorker(data);
      } catch (err) {
        console.error(err);
        if (err.response?.status === 404) {
            setError("Worker not found.");
        } else {
            setError(getErrorMessage(err, "Couldn't load this worker."));
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id, reloadKey]);
  // ^^ 'id' is included here in case id changes within URL while page remains open
  // (i.e. a button that links to a different worker)

  // --- handlers ---
  async function handleDelete() {
    const confirmDelete = window.confirm(`Delete ${worker.name}?`);

    if (!confirmDelete) {
        return;
    }

    setDeleting(true);
    try {
        await deleteWorker(worker._id);
        toast.success(`${worker.name} deleted.`);
        navigate("/workers");
    } catch (err) {
        console.error(err);
        toast.error(getErrorMessage(err, "Couldn't delete worker. Please try again."));
        setDeleting(false);
    }
  }

  function handleSaved() {
    setDialogOpen(false);
    reload(); // re-fetch so the page shows the edited values
  }

  // --- early returns: loading / error / nothing found ---
  if (loading) {
    return (
      <Layout>
        <PageLoader />
      </Layout>
    );
  }

  if (error || !worker) {
    return (
      <Layout>
        <Box sx={{ px: 5, py: 3, textAlign: "left" }}>
          <Alert severity="error" sx={{ mb: 2 }}>
            {error ?? "Worker not found."}
          </Alert>
          <Button startIcon={<FiArrowLeft />} onClick={() => navigate("/workers")}>
            Back to Workers
          </Button>
        </Box>
      </Layout>
    );
  }

  // --- the profile itself ---
  return (
    <Layout>
      <Box sx={{ px: 5, py: 3, textAlign: "left", maxWidth: 900 }}>
        <Button
          startIcon={<FiArrowLeft />}
          onClick={() => navigate("/workers")}
          sx={{ mb: 2 }}
          color="inherit"
        >
          Back to Workers
        </Button>

        {/* --- header: name + actions, same shape as the Workers header --- */}
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3 }}>
          <Box>
            <Typography variant="h3" component="h1" sx={{ fontWeight: 700, fontSize: 42 }}>
              {worker.name}
            </Typography>
            <Typography color="text.secondary">
              Employee ID {worker.userID} · {worker.designation}
            </Typography>
          </Box>

          <Box sx={{ display: "flex", gap: 1 }}>
            <AppButton onClick={() => setDialogOpen(true)} disabled={deleting}>
              <FiEdit2 style={{ marginRight: 8 }} /> Edit
            </AppButton>
            <Button
              variant="outlined"
              color="error"
              startIcon={deleting ? <CircularProgress size={16} color="inherit" /> : <FiTrash2 />}
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          </Box>
        </Box>

        <Section title="Contact">
          <InfoRow label="Email">{worker.email}</InfoRow>
          <InfoRow label="Employee ID">{worker.userID}</InfoRow>
        </Section>

        <Section title="Hours (this week)">
          <InfoRow label="Weekly range">
            {worker.weeklyMinHours}-{worker.weeklyMaxHours} hours
          </InfoRow>

          <InfoRow label="Worked">
            {worker.workedHours ?? 0} hours
          </InfoRow>

          <InfoRow label="Upcoming">
            {worker.currentScheduledHours ?? 0} hours
          </InfoRow>

          <InfoRow label="Week total">
            {getProjectedHours(worker)} hours
            {getHoursStatus(worker) === "over" && <Chip label="Over max" color="error" size="small" sx={{ ml: 1 }} />}
            {getHoursStatus(worker) === "under" && <Chip label="Under min" color="warning" size="small" sx={{ ml: 1 }} />}
          </InfoRow>
        </Section>

        <Section title="Skills & accommodations">
          <InfoRow label="Proficiencies">
            {Array.isArray(worker.proficiencies) && worker.proficiencies.length > 0 ? (
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                {worker.proficiencies.map((prof, idx) => {
                  const label = typeof prof === "string" ? prof : prof.name;
                  const key = typeof prof === "string" ? `${prof}-${idx}` : prof._id ?? idx;
                  return <Chip key={key} label={label} size="small" />;
                })}
              </Box>
            ) : (
              "None"
            )}
          </InfoRow>

          <InfoRow label="Accommodations">
            {Array.isArray(worker.accommodations) && worker.accommodations.length > 0 ? (
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                {worker.accommodations.map((acc, idx) => {
                  const label = typeof acc === "string" ? acc : acc.name;
                  const key = typeof acc === "string" ? `${acc}-${idx}` : acc._id ?? idx;
                  return <Chip key={key} label={label} size="small" color="warning" variant="outlined" />;
                })}
              </Box>
            ) : (
              "None"
            )}
          </InfoRow>
        </Section>

        <Section title="Record">
          <InfoRow label="Added">{new Date(worker.createdAt).toLocaleDateString()}</InfoRow>
          <InfoRow label="Last updated">{new Date(worker.updatedAt).toLocaleDateString()}</InfoRow>
        </Section>

        {/* Upcoming shifts would go here once the backend has a shift
            assignments endpoint. */}

        {dialogOpen && (
          <WorkerFormDialog
            worker={worker}
            onClose={() => setDialogOpen(false)}
            onSaved={handleSaved}
          />
        )}
      </Box>
    </Layout>
  );
}

export default WorkerProfile;
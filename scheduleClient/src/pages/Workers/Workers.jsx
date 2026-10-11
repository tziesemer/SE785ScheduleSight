// Manager's Workers roster: covers DASH-1 to DASH-4 and PROFILE-5
// in the requirements doc. Uses GET /api/workers.

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Chip,
  CircularProgress,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";

import AppButton from "../../components/common/AppButton";
import { getWorkers } from "../../services/workerService";

// TODO: confirm with Thomas. Requirements say these three; his
// design doc example uses "Technician".
const DESIGNATIONS = ["Full-time", "Part-time", "Volunteer"];

// Returns "under", "over", or "ok" for a worker's scheduled hours (DASH-4).
function getHoursStatus(worker) {
  // TODO (you): compare worker.currentScheduledHours against
  // worker.weeklyMinHours and worker.weeklyMaxHours.
  return "ok";
}

function Workers() {
  const navigate = useNavigate();

  // --- state ---
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [designation, setDesignation] = useState("");

  // --- load data whenever a filter changes ---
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
  }, [search, designation]); // <- the "dependency array": re-run when these change

  return (
    <Box sx={{ p: 4 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3 }}>
        <Typography variant="h4">Workers</Typography>
        {/* /workers/new doesn't exist yet; that's the next screen */}
        <AppButton variant="contained" onClick={() => navigate("/workers/new")}>
          Add worker
        </AppButton>
      </Box>

      {/* --- filters --- */}
      <Box sx={{ display: "flex", gap: 2, mb: 3 }}>
        <TextField
          label="Search name, email, username"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          size="small"
        />

        {/* TODO (you): a second TextField with `select` and label "Designation".
            Its value/onChange use `designation` / `setDesignation`.
            First option: <MenuItem value="">All</MenuItem>
            then one MenuItem per entry in DESIGNATIONS (use .map). */}
      </Box>

      {/* --- results --- */}
      {loading && <CircularProgress />}
      {error && <Typography color="error">{error}</Typography>}

      {!loading && !error && (
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Designation</TableCell>
                <TableCell>Weekly range</TableCell>
                <TableCell>Scheduled</TableCell>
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

                  {/* TODO (you): Designation cell */}

                  {/* TODO (you): Weekly range cell, e.g. "10–24 hrs" */}

                  <TableCell>
                    {worker.currentScheduledHours} hrs
                    {/* TODO (you): if getHoursStatus(worker) isn't "ok",
                        show a small <Chip> after the hours, e.g.
                        <Chip label="Over max" color="error" size="small" sx={{ ml: 1 }} />
                        and a "warning"-colored one for under min. */}
                  </TableCell>
                </TableRow>
              ))}

              {/* TODO (you): if workers is empty, show one row that says
                  "No workers match these filters." (hint: colSpan={4}) */}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}

export default Workers;

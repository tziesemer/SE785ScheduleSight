// Add / Edit worker pop-up (PROFILE-1, PROFILE-2) (one form does double duty)
//   - worker === null  -> "Add worker"  -> createWorker()
//   - worker is object -> "Edit worker" -> updateWorker()

import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "@mui/material";

import AppButton from "../../components/common/AppButton";
import { createWorker, updateWorker } from "../../services/workerService";
import { PROFICIENCY_OPTIONS, ACCOMMODATION_OPTIONS } from "../../constants/workerOptions";

const DESIGNATIONS = ["Full-time", "Part-time", "Volunteer"];

// "Add" case - empty form
const EMPTY_FORM = {
  userID: "",
  name: "",
  email: "",
  username: "",
  initialPassword: "",
  designation: "",
  weeklyMinHours: "",
  weeklyMaxHours: "",
  proficiencyId: "",
  accommodationId: "",
};

// Turns a worker object from the API into the flat shape the form uses.
function workerToForm(worker) {
  return {
    userID: worker.userID ?? "",
    name: worker.name ?? "",
    email: worker.email ?? "",
    username: worker.username ?? "",
    initialPassword: "",
    designation: worker.designation ?? "",
    weeklyMinHours: worker.weeklyMinHours ?? "",
    weeklyMaxHours: worker.weeklyMaxHours ?? "",
    proficiencyId: worker.Proficiency?.id ?? "",
    accommodationId: worker.Accomodation?.id ?? "",
  };
}

function WorkerFormDialog({ worker, onClose, onSaved }) {
  const isEditing = worker !== null;

  const [form, setForm] = useState(isEditing ? workerToForm(worker) : EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // One change handler for every field.
  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit() {
    setError(null);

    const min = Number(form.weeklyMinHours);
    const max = Number(form.weeklyMaxHours);
    if (min > max) {
      setError("Minimum weekly hours must not be higher than maximum weekly hours");
      return;
    }

    // Build the JSON body the API expects
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      designation: form.designation,
      weeklyMinHours: min,
      weeklyMaxHours: max,
      Proficiency: PROFICIENCY_OPTIONS.find((p) => p.id === form.proficiencyId),
      Accomodation: ACCOMMODATION_OPTIONS.find((a) => a.id === form.accommodationId),
    };

    if (!isEditing) {
      payload.userID = form.userID.trim();
      payload.username = form.username.trim();
      payload.initialPassword = form.initialPassword;
    }

    setSaving(true);
    try {
      if (isEditing) {
        await updateWorker(worker._id, payload);
      } else {
        await createWorker(payload);
      }

      onSaved(); // tell the parent page to close the dialog and reload the table
    } catch (err) {
      console.error(err);
      setError("Couldn't save this worker. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 700 }}>
        {isEditing ? "Edit Worker" : "Add Worker"}
      </DialogTitle>

      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {/* Two-column grid of fields */}
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2, mt: 1 }}>
          <TextField label="Full name" name="name" value={form.name} onChange={handleChange} required />
          <TextField label="Worker ID" name="userID" value={form.userID} onChange={handleChange} placeholder="WRK-105" required  disabled={isEditing}/>

          <TextField label="Email" name="email" type="email" value={form.email} onChange={handleChange} required />
          {!isEditing && (
            <TextField label="Username" name="username" value={form.username} onChange={handleChange} required />
          )}
          
          {!isEditing && (
            <TextField
              label="Initial password"
              name="initialPassword"
              type="password"
              value={form.initialPassword}
              onChange={handleChange}
              required
            />)}

          <TextField select label="Designation" name="designation" value={form.designation} onChange={handleChange} required>
            {DESIGNATIONS.map((d) => (
              <MenuItem key={d} value={d}>{d}</MenuItem>
            ))}
          </TextField>

          <TextField
            label="Weekly min hours"
            name="weeklyMinHours"
            type="number"
            value={form.weeklyMinHours}
            onChange={handleChange}
            slotProps={{ htmlInput: { min: 0 } }}
          />

          <TextField 
            label="Weekly max hours"
            name="weeklyMaxHours"
            type="number"
            value={form.weeklyMaxHours}
            onChange={handleChange}
            slotProps={{ htmlInput: { min: 0}}}
          />

          <TextField select label="Proficiency" name="proficiencyId" value={form.proficiencyId} onChange={handleChange} required>
            {PROFICIENCY_OPTIONS.map((p) => (
              <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
            ))}
          </TextField>

          <TextField select label="Accommodation" name="accommodationId" value={form.accommodationId} onChange={handleChange} required>
            {ACCOMMODATION_OPTIONS.map((a) => (
              <MenuItem key={a.id} value={a.id}>{a.name}</MenuItem>
            ))}
          </TextField>

        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} color="inherit" disabled={saving}>
          Cancel
        </Button>
        <AppButton onClick={handleSubmit} disabled={saving}>
          {isEditing ? "Update" : "Create"}
        </AppButton>
      </DialogActions>
    </Dialog>
  );
}

export default WorkerFormDialog;
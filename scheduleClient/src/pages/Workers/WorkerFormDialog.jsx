// Add / Edit worker pop-up (PROFILE-1, PROFILE-2, PROFILE-3, PROFILE-4, PROFILE-7)
//   - worker === null  -> "Add worker"  -> createWorker()
//   - worker is object -> "Edit worker" -> updateWorker()

import { useEffect, useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "@mui/material";
import { toast } from "react-toastify";

import AppButton from "../../components/common/AppButton";
import api from "../../services/api";
import { createWorker, updateWorker } from "../../services/workerService";
import { getWorkstations } from "../../services/workstationService";
import { PROFICIENCY_OPTIONS, ACCOMMODATION_OPTIONS } from "../../constants/workerOptions";
import { getErrorMessage } from "../../utils/getErrorMessage";

const DESIGNATIONS = ["Full-time", "Part-time", "Volunteer"];

const FALLBACK_PROFICIENCIES = PROFICIENCY_OPTIONS.map((p) => p.name);
const FALLBACK_ACCOMMODATIONS = ACCOMMODATION_OPTIONS
  .map((a) => a.name)
  .filter((name) => name.toLowerCase() !== "none");

// "Add" case - empty form
const EMPTY_FORM = {
  userID: "",
  name: "",
  email: "",
  username: "",
  designation: "",
  weeklyMinHours: "",
  weeklyMaxHours: "",
  proficiencies: [],
  accommodations: [],
};

// Turns a worker object from the API into the form shape.
function workerToForm(worker) {
  const proficiencies = Array.isArray(worker.proficiencies)
    ? worker.proficiencies
        .map((p) => (typeof p === "string" ? p : p?.name))
        .filter(Boolean)
    : [];

  const accommodations = Array.isArray(worker.accommodations)
    ? worker.accommodations
        .map((a) => (typeof a === "string" ? a : a?.name))
        .filter((name) => Boolean(name) && name.toLowerCase() !== "none")
    : [];

  return {
    userID: worker.userID ?? "",
    name: worker.name ?? "",
    email: worker.email ?? "",
    username: worker.username ?? "",
    designation: worker.designation ?? "",
    weeklyMinHours: worker.weeklyMinHours ?? "",
    weeklyMaxHours: worker.weeklyMaxHours ?? "",
    proficiencies,
    accommodations,
  };
}

function WorkerFormDialog({ worker, onClose, onSaved }) {
  const isEditing = worker !== null;

  const [form, setForm] = useState(isEditing ? workerToForm(worker) : EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [proficiencyChoices, setProficiencyChoices] = useState(FALLBACK_PROFICIENCIES);
  const [accommodationChoices, setAccommodationChoices] = useState(FALLBACK_ACCOMMODATIONS);

  // Load existing proficiencies and workstation categoryTags so selections match backend rules
  useEffect(() => {
    let active = true;
    async function loadCatalogOptions() {
      try {
        const [profRes, stations] = await Promise.all([
          api.get("/api/proficiencies", { params: { all: true } }),
          getWorkstations(),
        ]);

        if (!active) return;

        const apiProfs = (profRes.data?.proficiencies || [])
          .map((p) => p.name?.trim())
          .filter(Boolean);
        setProficiencyChoices(
          Array.from(new Set([...FALLBACK_PROFICIENCIES, ...apiProfs])).sort()
        );

        const stationTags = (Array.isArray(stations) ? stations : [])
          .flatMap((s) => s.categoryTags || [])
          .map((t) => String(t).trim())
          .filter(Boolean);
        setAccommodationChoices(
          Array.from(new Set([...FALLBACK_ACCOMMODATIONS, ...stationTags])).sort()
        );
      } catch (err) {
        console.error("Failed to load proficiency/accommodation options:", err);
      }
    }
    loadCatalogOptions();
    return () => {
      active = false;
    };
  }, []);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit() {
    const min = Number(form.weeklyMinHours || 0);
    const max = Number(form.weeklyMaxHours || 40);
    if (min > max) {
      toast.error("Minimum weekly hours must not be higher than maximum weekly hours.");
      return;
    }

    const cleanProficiencies = Array.from(
      new Set(form.proficiencies.map((p) => String(p).trim()).filter(Boolean))
    );
    const cleanAccommodations = Array.from(
      new Set(
        form.accommodations
          .map((a) => String(a).trim())
          .filter((name) => Boolean(name) && name.toLowerCase() !== "none")
      )
    );

    // Build the exact JSON body expected by POST /api/workers and PUT /api/workers/:id
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      designation: form.designation,
      weeklyMinHours: min,
      weeklyMaxHours: max,
      proficiencies: cleanProficiencies,
      accommodations: cleanAccommodations,
    };

    if (!isEditing) {
      payload.username = form.username.trim();
    }

    setSaving(true);
    try {
      if (isEditing) {
        await updateWorker(worker._id, payload);
      } else {
        await createWorker(payload);
      }

      toast.success(isEditing ? "Worker updated." : "Worker added.");
      onSaved();
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, "Couldn't save this worker. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 700 }}>
        {isEditing ? "Edit Worker" : "Add Worker"}
      </DialogTitle>

      <DialogContent>
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2, mt: 1 }}>
          <TextField label="Full name" name="name" value={form.name} onChange={handleChange} required />
          <TextField label="Email" name="email" type="email" value={form.email} onChange={handleChange} required />
          {!isEditing && (
            <TextField label="Username" name="username" value={form.username} onChange={handleChange} required />
          )}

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
            slotProps={{ htmlInput: { min: 0 } }}
          />

          <Autocomplete
            multiple
            freeSolo
            options={proficiencyChoices}
            value={form.proficiencies}
            onChange={(_, newValue) =>
              setForm((prev) => ({ ...prev, proficiencies: newValue }))
            }
            sx={{ gridColumn: "1 / -1" }}
            renderTags={(value, getTagProps) =>
              value.map((option, index) => {
                const { key, ...tagProps } = getTagProps({ index });
                return <Chip key={key} label={option} size="small" {...tagProps} />;
              })
            }
            renderInput={(params) => (
              <TextField
                {...params}
                label="Proficiencies"
                placeholder="Select or type and press Enter"
              />
            )}
          />

          <Autocomplete
            multiple
            freeSolo
            options={accommodationChoices}
            value={form.accommodations}
            onChange={(_, newValue) =>
              setForm((prev) => ({ ...prev, accommodations: newValue }))
            }
            sx={{ gridColumn: "1 / -1" }}
            renderTags={(value, getTagProps) =>
              value.map((option, index) => {
                const { key, ...tagProps } = getTagProps({ index });
                return (
                  <Chip
                    key={key}
                    label={option}
                    size="small"
                    color="warning"
                    variant="outlined"
                    {...tagProps}
                  />
                );
              })
            }
            renderInput={(params) => (
              <TextField
                {...params}
                label="Accommodations"
                placeholder="Select workstation restrictions or type and press Enter"
              />
            )}
          />
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} color="inherit" disabled={saving}>
          Cancel
        </Button>
        <AppButton
          onClick={handleSubmit}
          disabled={saving}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}
        >
          {saving ? "Saving..." : isEditing ? "Update" : "Create"}
        </AppButton>
      </DialogActions>
    </Dialog>
  );
}

export default WorkerFormDialog;
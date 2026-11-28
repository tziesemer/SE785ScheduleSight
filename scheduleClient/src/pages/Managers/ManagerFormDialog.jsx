import {
  Button,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
} from "@mui/material";

import { useState } from "react";
import { toast } from "react-toastify";

import AppButton from "../../components/common/AppButton";

import { createManager, updateManager } from "../../services/managerService";
import { getErrorMessage } from "../../utils/getErrorMessage";

function ManagerFormDialog({ manager, onClose, onSaved }) {
  const [formData, setFormData] = useState({
    name: manager?.name || "",

    email: manager?.email || "",

    username: manager?.username || "",
  });
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      if (manager) {
        await updateManager(manager._id, {
          name: formData.name,

          email: formData.email,
        });
      } else {
        await createManager(formData);
      }

      toast.success(manager ? "Manager updated." : "Manager added.");
      onSaved();
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, "Couldn't save this manager. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{manager ? "Edit Manager" : "Add Manager"}</DialogTitle>

      <DialogContent>
        <TextField
          label="Name"
          fullWidth
          margin="normal"
          value={formData.name}
          onChange={(e) =>
            setFormData({
              ...formData,
              name: e.target.value,
            })
          }
        />

        <TextField
          label="Email"
          fullWidth
          margin="normal"
          value={formData.email}
          onChange={(e) =>
            setFormData({
              ...formData,
              email: e.target.value,
            })
          }
        />

        {!manager && (
          <TextField
            label="Username"
            fullWidth
            margin="normal"
            value={formData.username}
            onChange={(e) =>
              setFormData({
                ...formData,
                username: e.target.value,
              })
            }
          />
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} color="inherit" disabled={saving}>
          Cancel
        </Button>

        <AppButton
          onClick={handleSave}
          disabled={saving}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}
        >
          {saving ? "Saving..." : "Save"}
        </AppButton>
      </DialogActions>
    </Dialog>
  );
}

export default ManagerFormDialog;

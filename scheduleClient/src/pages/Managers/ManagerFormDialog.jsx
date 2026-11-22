import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
} from "@mui/material";

import { useState } from "react";

import AppButton from "../../components/common/AppButton";

import { createManager, updateManager } from "../../services/managerService";

function ManagerFormDialog({ manager, onClose, onSaved }) {
  const [formData, setFormData] = useState({
    name: manager?.name || "",

    email: manager?.email || "",

    username: manager?.username || "",
  });

  async function handleSave() {
    try {
      if (manager) {
        await updateManager(manager._id, {
          name: formData.name,

          email: formData.email,
        });
      } else {
        await createManager(formData);
      }

      onSaved();
    } catch (error) {
      console.error(error);
    }
  }

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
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
        <AppButton variant="secondary" onClick={onClose}>
          Cancel
        </AppButton>

        <AppButton onClick={handleSave}>Save</AppButton>
      </DialogActions>
    </Dialog>
  );
}

export default ManagerFormDialog;

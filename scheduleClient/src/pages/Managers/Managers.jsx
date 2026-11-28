import { useEffect, useState } from "react";

import {
  Alert,
  Box,
  CircularProgress,
  IconButton,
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
import { toast } from "react-toastify";

import { FiEdit2, FiTrash2 } from "react-icons/fi";

import Layout from "../../components/Layout/Layout";
import AppButton from "../../components/common/AppButton";
import PageLoader from "../../components/common/PageLoader";
import { getErrorMessage } from "../../utils/getErrorMessage";

import { getManagers, deleteManager } from "../../services/managerService";

import ManagerFormDialog from "./ManagerFormDialog";

function Managers() {
  const [managers, setManagers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingManager, setEditingManager] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await getManagers({
          search,
        });

        setManagers(data);
      } catch (err) {
        console.error(err);
        setError(getErrorMessage(err, "Couldn't load managers."));
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [search, reloadKey]);

  async function handleDelete(manager) {
    if (!window.confirm(`Deactivate ${manager.name}?`)) {
      return;
    }

    setDeletingId(manager._id);
    try {
      await deleteManager(manager._id);
      toast.success(`${manager.name} deactivated.`);
      reload();
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, "Couldn't deactivate manager. Please try again."));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Layout>
      <Box
        sx={{
          px: 5,
          py: 3,
        }}
      >
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            mb: 3,
          }}
        >
          <Typography variant="h3" fontWeight={700}>
            Managers
          </Typography>

          <AppButton
            onClick={() => {
              setEditingManager(null);

              setDialogOpen(true);
            }}
          >
            + Add Manager
          </AppButton>
        </Box>

        <TextField
          label="Search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          size="small"
          sx={{
            mb: 3,
            width: 300,
          }}
        />

        {loading && <PageLoader />}
        {!loading && error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {!loading && !error && (
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>User ID</TableCell>

                  <TableCell>Name</TableCell>

                  <TableCell>Email</TableCell>

                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>

              <TableBody>
                {managers.map((manager) => (
                  <TableRow key={manager._id}>
                    <TableCell>{manager.userID}</TableCell>

                    <TableCell>{manager.name}</TableCell>

                    <TableCell>{manager.email}</TableCell>

                    <TableCell align="right">
                      <Tooltip title="Edit">
                        <IconButton
                          onClick={() => {
                            setEditingManager(manager);

                            setDialogOpen(true);
                          }}
                        >
                          <FiEdit2 />
                        </IconButton>
                      </Tooltip>

                      <Tooltip title="Deactivate">
                        <span>
                          <IconButton
                            color="error"
                            disabled={deletingId === manager._id}
                            onClick={() => handleDelete(manager)}
                          >
                            {deletingId === manager._id ? <CircularProgress size={18} /> : <FiTrash2 />}
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}

                {managers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} align="center">
                      No managers match this search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {dialogOpen && (
          <ManagerFormDialog
            manager={editingManager}
            onClose={() => setDialogOpen(false)}
            onSaved={() => {
              setDialogOpen(false);

              reload();
            }}
          />
        )}
      </Box>
    </Layout>
  );
}

export default Managers;

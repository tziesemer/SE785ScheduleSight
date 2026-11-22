import { useEffect, useState } from "react";

import {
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

import { FiEdit2, FiTrash2 } from "react-icons/fi";

import Layout from "../../components/Layout/Layout";
import AppButton from "../../components/common/AppButton";

import { getManagers, deleteManager } from "../../services/managerService";

import ManagerFormDialog from "./ManagerFormDialog";

function Managers() {
  const [managers, setManagers] = useState([]);

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);

  const [dialogOpen, setDialogOpen] = useState(false);

  const [editingManager, setEditingManager] = useState(null);

  const [reloadKey, setReloadKey] = useState(0);

  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);

        const data = await getManagers({
          search,
        });

        setManagers(data);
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

    await deleteManager(manager._id);

    reload();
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

        {loading && <CircularProgress />}

        {!loading && (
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
                        <IconButton
                          color="error"
                          onClick={() => handleDelete(manager)}
                        >
                          <FiTrash2 />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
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

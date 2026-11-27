import { useEffect, useState } from "react";
import { Alert, CircularProgress } from "@mui/material";
import { toast } from "react-toastify";
import Layout from "../../components/Layout/Layout";
import PageLoader from "../../components/common/PageLoader";
import "../../styles/workstations.css";
import { FiEdit2, FiMenu } from "react-icons/fi";
import {
  getWorkstations,
  createWorkstation,
  updateWorkstation,
  deleteWorkstation,
  reorderWorkstations,
} from "../../services/workstationService";
import { getErrorMessage } from "../../utils/getErrorMessage";

function Workstations() {
  const [workstations, setWorkstations] = useState([]);

  // --- loading / error state ---
  const [loading, setLoading] = useState(true); // page is fetching the list
  const [error, setError] = useState(null); // the list failed to load
  const [saving, setSaving] = useState(false); // Create / Update is running
  const [reordering, setReordering] = useState(false); // a drag-and-drop save is running

  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);

  const [editingId, setEditingId] = useState(null);

  const [search, setSearch] = useState("");
  const [formData, setFormData] = useState({
    name: "",
    categoryTags: "",
  });
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    async function loadWorkstations() {
      setLoading(true);
      setError(null);
      try {
        const data = await getWorkstations();
        const sorted = [...data].sort((a, b) => a.priorityOrder - b.priorityOrder);
        setWorkstations(sorted);
      } catch (err) {
        console.error(err);
        setError(getErrorMessage(err, "Couldn't load workstations."));
      } finally {
        setLoading(false);
      }
    }
    loadWorkstations();
  }, [reloadKey]);

  const resetForm = () => {
    setEditingId(null);
    setFormData({
      name: "",
      categoryTags: "",
    });
  };

  const handleSubmit = async () => {
    if (!formData.name.trim()) {
      toast.error("Please enter a workstation name.");
      return;
    }

    const existing = workstations.find((ws) => ws._id === editingId);
    const priority = editingId ? existing?.priorityOrder : workstations.length + 1;

    const payload = {
      name: formData.name.trim(),
      priorityOrder: priority,
      categoryTags: formData.categoryTags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    };

    setSaving(true);
    try {
      if (editingId) {
        await updateWorkstation(editingId, payload);
      } else {
        await createWorkstation(payload);
      }

      toast.success(editingId ? "Workstation updated." : "Workstation added.");
      setIsModalOpen(false);
      resetForm();
      reload();
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, "Couldn't save this workstation. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (workstation) => {
    setEditingId(workstation._id);
    setFormData({
      name: workstation.name || "",
      categoryTags: workstation.categoryTags?.join(", ") || "",
    });
    setIsModalOpen(true);
  };

  // NOTE: no Delete button is rendered yet, so nothing calls this right now.
  const handleDelete = async (id) => {
    if (!window.confirm("Delete workstation?")) {
      return;
    }

    try {
      await deleteWorkstation(id);
      toast.success("Workstation deleted.");
      reload();
    } catch (err) {
      console.error(err);
      toast.error(getErrorMessage(err, "Couldn't delete workstation. Please try again."));
    }
  };

  const filteredWorkstations = workstations.filter((item) =>
    item.name?.toLowerCase().includes(search.toLowerCase()),
  );

  // Only allow dragging when no search is active AND no reorder is still saving.
  const canDrag = search.trim() === "" && !reordering;

  const handleDragStart = (e, id) => {
    setDraggedId(id);
    // Firefox won't start a drag unless some data is set:
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e, id) => {
    e.preventDefault();
    if (id !== dragOverId) setDragOverId(id);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDragOverId(null);
  };

  //   moveItem(["A","B","C","D"], 0, 2)  ->  ["B","C","A","D"]
  const moveItem = (list, fromIndex, toIndex) => {
    const copy = [...list];
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    return copy;
  };

  const handleDrop = async (e, targetId) => {
    e.preventDefault();

    if (!draggedId || draggedId === targetId) {
      handleDragEnd();
      return;
    }

    const fromIndex = workstations.findIndex((ws) => ws._id === draggedId);
    const toIndex = workstations.findIndex((ws) => ws._id === targetId);

    const reordered = moveItem(workstations, fromIndex, toIndex);

    const renumbered = reordered.map((ws, index) => ({
      ...ws,
      priorityOrder: index + 1,
    }));

    // Keep a copy of the old order in case the server call fails.
    const previous = workstations;

    // "Optimistic update": show the new order right away, then save it.
    setWorkstations(renumbered);
    handleDragEnd();

    setReordering(true);
    try {
      await reorderWorkstations(renumbered.map((ws) => ws._id));
      toast.success("Priority order saved.");
    } catch (err) {
      console.error(err);
      setWorkstations(previous);
      toast.error(getErrorMessage(err, "Couldn't save the new order. It has been put back."));
    } finally {
      setReordering(false);
    }
  };


    return (
        <div className="workstations-page">
        <Layout></Layout>
        <div className="page-container">

            {/* <div className="breadcrumb">
                ScheduleSight
            </div> */}

            <div className="page-header">

                <h1 className="page-title">
                    Workstations
                </h1>

                <button
                    className="add-btn"
                    onClick={() => {
                        resetForm();
                        setIsModalOpen(true);
                    }}
                >
                    + Add Workstation
                </button>

            </div>

            {loading && <PageLoader />}
            {!loading && error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {!loading && !error && (

            <div className="table-card">

                <table className="workstation-table">

                    <thead>
                        <tr>
                            <th style={{ width: 40 }}></th>
                            <th>Name</th>
                            <th>Priority</th>
                            <th>Categories</th>
                            <th>Actions</th>
                        </tr>
                    </thead>

                    <tbody>

                        {filteredWorkstations.map(
                            (item) => (
                                <tr
                                    key={item._id}
                                    draggable={canDrag}
                                    onDragStart={(e) => handleDragStart(e, item._id)}
                                    onDragOver={(e) => handleDragOver(e, item._id)}
                                    onDrop={(e) => handleDrop(e, item._id)}
                                    onDragEnd={handleDragEnd}
                                    className={`${draggedId === item._id ? "dragging" : ""} ${dragOverId === item._id && draggedId !== item._id ? "drag-over" : ""}`.trim()}
                                >
                                    <td className="drag-handle">
                                        {canDrag && <FiMenu />}
                                    </td>

                                    <td>{item.name}</td>

                                    <td>
                                        {item.priorityOrder}
                                    </td>

                                    <td>

                                        {item.categoryTags?.map(
                                            (tag) => (
                                                <span
                                                    key={tag}
                                                    className="tag"
                                                >
                                                    {tag}
                                                </span>
                                            )
                                        )}

                                    </td>

                                    <td>

                                        <button
                                            className="icon-btn"
                                            onClick={() =>
                                                handleEdit(item)
                                            }
                                        >
                                            <FiEdit2 />
                                        </button>

                                    </td>

                                </tr>
                            )
                        )}

                        {filteredWorkstations.length === 0 && (
                            <tr>
                                <td colSpan={5} style={{ textAlign: "center" }}>
                                    No workstations yet. Click "+ Add Workstation" to create one.
                                </td>
                            </tr>
                        )}

                    </tbody>

                </table>

            </div>
            )}

            {
                isModalOpen && (

                    <div className="modal-overlay">

                        <div className="modal-content">

                            <h2 className="modal-title">

                                {
                                    editingId
                                        ? "Edit Workstation"
                                        : "Add Workstation"
                                }

                            </h2>

                            <div className="modal-group">

                                <label>
                                    Name
                                </label>

                                <input
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            name: e.target.value,
                                        })
                                    }
                                />

                            </div>

                            <div className="modal-group">

                                <label>
                                    Category Tags
                                </label>

                                <input
                                    placeholder="Standing, Walking, Heavy Lifting"
                                    value={formData.categoryTags}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            categoryTags:
                                                e.target.value,
                                        })
                                    }
                                />

                            </div>

                            <div className="modal-actions">

                                <button
                                    className="cancel-btn"
                                    disabled={saving}
                                    onClick={() => {
                                        setIsModalOpen(false);
                                        resetForm();
                                    }}
                                >
                                    Cancel
                                </button>

                                <button
                                    className="add-btn"
                                    onClick={handleSubmit}
                                    disabled={saving}
                                    style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
                                >
                                    {saving && <CircularProgress size={16} color="inherit" />}
                                    {saving
                                        ? "Saving..."
                                        : editingId
                                            ? "Update"
                                            : "Create"}
                                </button>

                            </div>

                        </div>

                    </div>

                )
            }
        </div>
        </div>
    );
}

export default Workstations;
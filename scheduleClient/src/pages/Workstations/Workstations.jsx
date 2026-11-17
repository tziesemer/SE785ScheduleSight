import { useEffect, useState } from "react";
import Layout from "../../components/Layout/Layout";
import "../../styles/workstations.css";
import { FiEdit2, FiMenu } from "react-icons/fi";
import {
  getWorkstations,
  createWorkstation,
  updateWorkstation,
  deleteWorkstation,
  reorderWorkstations,
} from "../../services/workstationService";

function Workstations() {
  const [workstations, setWorkstations] = useState([]);

  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);

  const [editingId, setEditingId] = useState(null);

  const [search, setSearch] = useState("");
  const [formData, setFormData] = useState({
    name: "",
    categoryTags: "",
  });
    const [isModalOpen, setIsModalOpen] =
        useState(false);
  useEffect(() => {
    loadWorkstations();
  }, []);

  const loadWorkstations = async () => {
    try {
        const data = await getWorkstations();

        const sorted = [...data].sort((a, b) => a.priorityOrder -b.priorityOrder);

        setWorkstations(sorted);
    } catch (error) {
      console.error(error);
    }
  };

    const resetForm = () => {

        setEditingId(null);

        setFormData({
            name: "",
            categoryTags: "",
        });
    };
    const handleSubmit =
        async () => {
            const existing = workstations.find((ws) => ws._id === editingId);

            const priority = editingId ? existing?.priorityOrder : workstations.length + 1;

            const payload = {
                name: formData.name,

                priorityOrder: priority,

                categoryTags:
                    formData.categoryTags
                        .split(",")
                        .map((tag) =>
                            tag.trim()
                        )
                        .filter(Boolean),
            };

            try {

                if (editingId) {

                    await updateWorkstation(
                        editingId,
                        payload
                    );

                } else {

                    await createWorkstation(
                        payload
                    );

                }

                setIsModalOpen(false);

                resetForm();

                loadWorkstations();

            } catch (error) {

                console.error(error);

            }
        };

    const handleEdit = (
        workstation
    ) => {

        setEditingId(
            workstation._id
        );

        setFormData({
            name:
                workstation.name || "",

            categoryTags:
                workstation.categoryTags?.join(", ")
                || "",
        });
        setIsModalOpen(true);
    };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete workstation?")) {
      return;
    }

    try {
      await deleteWorkstation(id);

      loadWorkstations();
    } catch (error) {
      console.error(error);
    }
  };

  const filteredWorkstations = workstations.filter((item) =>
    item.name?.toLowerCase().includes(search.toLowerCase()),
  );

  // Only allow dragging when no search is active.
  const canDrag = search.trim() === "";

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

  // Pure helper: returns a NEW array with the item at `fromIndex` moved to `toIndex`.
  // Keeping this separate from React makes it easy to test in your head (or in the console).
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

    try {
      await reorderWorkstations(renumbered.map((ws) => ws._id));
    } catch (error) {
      console.error(error);
      setWorkstations(previous);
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

                    </tbody>

                </table>

            </div>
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
                                >
                                    {
                                        editingId
                                            ? "Update"
                                            : "Create"
                                    }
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
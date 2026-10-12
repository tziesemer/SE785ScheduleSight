import { useEffect, useState } from "react";
import Layout from "../../components/Layout/Layout";
import "../../styles/workstations.css";
import { FiEdit2 } from "react-icons/fi";
import {
  getWorkstations,
  createWorkstation,
  updateWorkstation,
  deleteWorkstation,
} from "../../services/workstationService";

function Workstations() {
  const [workstations, setWorkstations] = useState([]);

  const [editingId, setEditingId] = useState(null);

  const [search, setSearch] = useState("");
  const [priorityError,setPriorityError] = useState("");
  const [formData, setFormData] = useState({
    name: "",
    priorityOrder: "",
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

      setWorkstations(data);
    } catch (error) {
      console.error(error);
    }
  };
    const isPriorityUnique = (
        priority,
        currentId = null
    ) => {
        return !workstations.some(
            (workstation) =>
                workstation.priorityOrder ===
                Number(priority) &&
                workstation._id !== currentId
        );
    };
    const resetForm = () => {

        setEditingId(null);

        setFormData({
            name: "",
            priorityOrder: "",
            categoryTags: "",
        });
        setPriorityError("");
    };
    const handleSubmit =
        async () => {
            const priority = Number(formData.priorityOrder);
            if (
                !isPriorityUnique(
                    priority,
                    editingId
                )
            ) {

                setPriorityError(
                    `Priority ${priority} already exists`
                );

                return;
            }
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

            priorityOrder:
                workstation.priorityOrder || "",

            categoryTags:
                workstation.categoryTags?.join(", ")
                || "",
        });
        setPriorityError("");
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
                            <th>Name</th>
                            <th>Priority</th>
                            <th>Categories</th>
                            <th>Actions</th>
                        </tr>
                    </thead>

                    <tbody>

                        {filteredWorkstations.map(
                            (item) => (
                                <tr key={item._id}>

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
                                    Priority Order
                                </label>

                                <input
                                    type="number"
                                    value={formData.priorityOrder}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            priorityOrder:
                                                e.target.value,
                                        })
                                    }
                                />
                                    {
                                        priorityError && (
                                            <p
                                                style={{
                                                    color: "#dc2626",
                                                    fontSize: "12px",
                                                    marginTop: "6px"
                                                }}
                                            >
                                                {priorityError}
                                            </p>
                                        )
                                    }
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

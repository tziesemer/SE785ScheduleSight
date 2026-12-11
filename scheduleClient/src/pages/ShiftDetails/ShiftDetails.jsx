import { useEffect, useState } from "react";

import { useNavigate, useParams } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from "@mui/material";
import "../../styles/schedules.css";
import {
  getShiftById,
  addWorkstationRequirement,
  assignWorker,
  updateShift,
  removeAssignment,
  publishShift,
  completeShift,
  updateWorkerAssignment,
  updateWorkstationRequirement,
  deleteWorkstationRequirement,
} from "../../services/shiftService";
import { getWorkstations } from "../../services/workstationService";
import Layout from "../../components/Layout/Layout";
import PageLoader from "../../components/common/PageLoader";
import { toast } from "react-toastify";
import { formatForDateTimeLocal } from "../../utils/dateUtils";
import { getWorkers } from "../../services/workerService";
import { getErrorMessage } from "../../utils/getErrorMessage";
import { FaTrashAlt } from "react-icons/fa";
import { FiEdit2, FiTrash2 } from "react-icons/fi";
import ShiftTimeFields from "../../components/common/ShiftTimeFields";
import {
  EMPTY_SHIFT_TIMES,
  buildShiftTimes,
  shiftTimesFromDates,
  formatShiftRange,
 } from "../../utils/shiftTime";

function ShiftDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  // --- page data ---
  const [shift, setShift] = useState(null);
  const [workstations, setWorkstations] = useState([]);
  const [workers, setWorkers] = useState([]);

  // --- page loading / error ---
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  // --- button loaders (one per action) ---
  const [saving, setSaving] = useState(false); // Add Workstation modal
  const [savingAssignment, setSavingAssignment] = useState(false); // Assign Worker modal
  const [savingEdit, setSavingEdit] = useState(false); // Edit Shift modal
  const [publishing, setPublishing] = useState(false); // Publish Shift button
  const [removingId, setRemovingId] = useState(null); // which assignment's trash icon is working
  const [workstationRemovingId, setWorkstationRemovingId] = useState(null); // which assignment's trash icon is working

  // --- Add Workstation modal ---
  const [showWorkstationModal, setShowWorkstationModal] = useState(false);
  const [selectedWorkstation, setSelectedWorkstation] = useState("");
  const [requiredWorkers, setRequiredWorkers] = useState(1);
  const [workstationTimes, setWorkstationTimes] = useState(EMPTY_SHIFT_TIMES);

  // --- Assign Worker modal ---
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedRequirement, setSelectedRequirement] = useState(null);
  const [selectedWorker, setSelectedWorker] = useState("");
  const [breakMinutes, setBreakMinutes] = useState(30);
  const [notes, setNotes] = useState("");

  // --- Edit Shift modal ---
  const [showEditModal, setShowEditModal] = useState(false);
  const [editShift, setEditShift] = useState({
    name: "",
    status: "draft",
    ...EMPTY_SHIFT_TIMES,
  });

  // --- Edit Assignment modal ---
  const [showEditAssignmentModal, setShowEditAssignmentModal] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState(null);
  const [editingRequirementId, setEditingRequirementId] = useState(null);
  const [assignmentForm, setAssignmentForm] = useState({
    startsAt: "",
    endsAt: "",
    breakMinutes: 0,
    status: "scheduled",
    notes: "",
  });
// --- Edit Workstation Requirement modal ---
const [showEditRequirementModal, setShowEditRequirementModal] = useState(false);
const [editingRequirement, setEditingRequirement] = useState(null);
const [requirementForm, setRequirementForm] = useState({
  workstationId: "",
  requiredWorkers: 1,
  startsAt: "",
  endsAt: "",
});

const [savingRequirement, setSavingRequirement] = useState(false);
const [deletingRequirement, setDeletingRequirement] = useState(false);
const [requirementToDelete, setRequirementToDelete] = useState(null);
  // --- first load (and again if the :id in the URL changes) ---
  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await getShiftById(id);
        if (!cancelled) setShift(data);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setLoadError(
            err.response?.status === 404
              ? "Shift not found."
              : getErrorMessage(err, "Couldn't load this shift."),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    async function loadWorkstationOptions() {
      try {
        const data = await getWorkstations();
        if (!cancelled) setWorkstations(data || []);
      } catch (err) {
        console.error(err);
        if (!cancelled)
          toast.error(
            getErrorMessage(err, "Couldn't load the workstation list."),
          );
      }
    }

    async function loadWorkerOptions() {
      try {
        const data = await getWorkers();
        if (!cancelled) setWorkers(data || []);
      } catch (err) {
        console.error(err);
        if (!cancelled)
          toast.error(getErrorMessage(err, "Couldn't load the worker list."));
      }
    }

    loadPage();
    loadWorkstationOptions();
    loadWorkerOptions();

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function refreshShift() {
    try {
      const data = await getShiftById(id);
      setShift(data);
    } catch (err) {
      console.error(err);
      toast.error(
        getErrorMessage(
          err,
          "Saved, but couldn't refresh the page. Try reloading.",
        ),
      );
    }
  }

  // --- numbers for the summary cards ---
  const canPublish =
    shift?.workstationAssignments?.length > 0 &&
    shift.workstationAssignments.every(
      (ws) => ws.assignments.length >= ws.requiredWorkers,
    );

  const totalRequired =
    shift?.workstationAssignments?.reduce(
      (sum, ws) => sum + ws.requiredWorkers,
      0,
    ) || 0;

  const totalAssigned =
    shift?.workstationAssignments?.reduce(
      (sum, ws) => sum + ws.assignments.length,
      0,
    ) || 0;

  // --- handlers ---
  async function handleAssignWorker() {
    if (!selectedWorker) {
      toast.error("Please choose a worker.");
      return;
    }

    setSavingAssignment(true);
    try {
      await assignWorker(shift._id, selectedRequirement._id, {
        workerId: selectedWorker,
        startsAt: selectedRequirement.startsAt,
        endsAt: selectedRequirement.endsAt,
        breakMinutes: Number(breakMinutes),
        notes,
      });

      toast.success("Worker assigned.");
      setShowAssignModal(false);
      setSelectedWorker("");
      setNotes("");
      setBreakMinutes(30);
      await refreshShift();
    } catch (err) {
      console.error(err);
      toast.error(
        getErrorMessage(err, "Couldn't assign this worker. Please try again."),
      );
    } finally {
      setSavingAssignment(false);
    }
  }
function openEditRequirementModal(ws) {
  setEditingRequirement(ws);

  setRequirementForm({
    workstationId: ws.workstationId?._id || ws.workstationId || "",

    requiredWorkers: ws.requiredWorkers,

    startsAt: formatForDateTimeLocal(ws.startsAt),

    endsAt: formatForDateTimeLocal(ws.endsAt),
  });

  setShowEditRequirementModal(true);
}
async function handleUpdateRequirement() {
  if (!editingRequirement || savingRequirement) {
    return;
  }

  const start = new Date(requirementForm.startsAt);
  const end = new Date(requirementForm.endsAt);

  const required = Number(requirementForm.requiredWorkers);

  if (!requirementForm.workstationId) {
    toast.error("Please select a workstation.");
    return;
  }

  if (!Number.isInteger(required) || required < 1) {
    toast.error("Required workers must be at least 1.");
    return;
  }

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end <= start
  ) {
    toast.error("Please enter a valid time range.");
    return;
  }

  const shiftStart = new Date(shift.startsAt);
  const shiftEnd = new Date(shift.endsAt);

  if (start < shiftStart || end > shiftEnd) {
    toast.error(
      "Workstation times must be within the shift's start and end times.",
    );
    return;
  }

  try {
    setSavingRequirement(true);

    await updateWorkstationRequirement(shift._id, editingRequirement._id, {
      workstationId: requirementForm.workstationId,
      requiredWorkers: required,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
    });

    toast.success("Workstation requirement updated successfully.");

    setShowEditRequirementModal(false);
    setEditingRequirement(null);

    await refreshShift();
  } catch (error) {
    console.error(error);

    toast.error(
      error.response?.data?.message ||
        "Failed to update workstation requirement.",
    );
  } finally {
    setSavingRequirement(false);
  }
}
  function openEditShiftModal() {
    setEditShift({
      name: shift.name,
      status: shift.status,
      ...shiftTimesFromDates(shift.startsAt, shift.endsAt),
    });
    setShowEditModal(true);
  }

  async function handleUpdateShift() {
    const times = buildShiftTimes(editShift);

    if (!editShift.name.trim() || !times) {
      toast.error(
        "Please fill in the shift name, start date and hour, and duration.",
      );
      return;
    }

    setSavingEdit(true);
    try {
      await updateShift(shift._id, {
        name: editShift.name.trim(),
        startsAt: times.startsAt.toISOString(),
        endsAt: times.endsAt.toISOString(),
        status: editShift.status,
      });

      toast.success("Shift updated.");
      setShowEditModal(false);
      await refreshShift();
    } catch (err) {
      console.error(err);
      toast.error(
        getErrorMessage(err, "Couldn't update this shift. Please try again."),
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleAddWorkstation() {
    if (!selectedWorkstation) {
      toast.error("Please choose a workstation.");
      return;
    }

    const times = buildShiftTimes(workstationTimes);

    if (!times) {
      toast.error("Please fill in the start date and hour, and duration.");
      return;
    }

    const shiftStart = new Date(shift.startsAt);
    const shiftEnd = new Date(shift.endsAt);

    if (times.startsAt < shiftStart || times.endsAt > shiftEnd) {
      toast.error(
        `Workstation hours must fall within the shift: ${formatShiftRange(shiftStart, shiftEnd)}`,
      );
      return;
    }

    setSaving(true);
    try {
      await addWorkstationRequirement(shift._id, {
        workstationId: selectedWorkstation,
        requiredWorkers: Number(requiredWorkers),
        startsAt: times.startsAt.toISOString(),
        endsAt: times.endsAt.toISOString(),
      });

      toast.success("Workstation added.");
      setSelectedWorkstation("");
      setRequiredWorkers(1);
      setShowWorkstationModal(false);
      await refreshShift();
    } catch (err) {
      console.error(err);
      toast.error(
        getErrorMessage(
          err,
          "Couldn't add this workstation. Please try again.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveWorker(requirementId, assignmentId) {
    setRemovingId(assignmentId);
    try {
      await removeAssignment(shift._id, requirementId, assignmentId);
      toast.success("Worker removed.");
      await refreshShift();
    } catch (err) {
      console.error(err);
      toast.error(
        getErrorMessage(err, "Couldn't remove this worker. Please try again."),
      );
    } finally {
      setRemovingId(null);
    }
  }
async function handleDeleteRequirement(force = false) {
  if (!requirementToDelete || deletingRequirement) {
    return;
  }

  try {
    setDeletingRequirement(true);

    await deleteWorkstationRequirement(
      shift._id,
      requirementToDelete._id,
      force,
    );

    toast.success("Workstation requirement removed successfully.");

    setRequirementToDelete(null);

    await refreshShift();
  } catch (error) {
    console.error(error);

    toast.error(
      error.response?.data?.message ||
        "Failed to remove workstation requirement.",
    );
  } finally {
    setDeletingRequirement(false);
  }
}
  function handleEditAssignment(requirementId, assignment) {
    setEditingRequirementId(requirementId);

    setEditingAssignment(assignment);

    setAssignmentForm({
      startsAt: formatForDateTimeLocal(assignment.startsAt),
      endsAt: formatForDateTimeLocal(assignment.endsAt),
      breakMinutes: assignment.breakMinutes ?? 0,
      status: assignment.status || "scheduled",
      notes: assignment.notes || "",
    });

    setShowEditAssignmentModal(true);
  }
  async function handleUpdateAssignment() {
    if (!editingAssignment || !editingRequirementId) {
      return;
    }

    const start = new Date(assignmentForm.startsAt);
    const end = new Date(assignmentForm.endsAt);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      toast.error("End time must be after start time.");
      return;
    }

    const breakMinutes = Number(assignmentForm.breakMinutes);

    if (
      !Number.isInteger(breakMinutes) ||
      breakMinutes < 0 ||
      breakMinutes >= (end - start) / 60000
    ) {
      toast.error("Enter valid break minutes.");
      return;
    }

    try {
      setSavingAssignment(true);

      await updateWorkerAssignment(
        shift._id,
        editingRequirementId,
        editingAssignment._id,
        {
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
          breakMinutes,
          status: assignmentForm.status,
          notes: assignmentForm.notes,
        },
      );

      toast.success("Worker assignment updated successfully.");

      setShowEditAssignmentModal(false);
      setEditingAssignment(null);
      setEditingRequirementId(null);

      await refreshShift();
    } catch (error) {
      console.error(error);

      toast.error(
        error.response?.data?.message || "Failed to update worker assignment.",
      );
    } finally {
      setSavingAssignment(false);
    }
  }

  async function handlePublishShift() {
    setPublishing(true);
    try {
      await publishShift(shift._id);
      toast.success("Shift published.");
      await refreshShift();
    } catch (err) {
      console.error(err);
      toast.error(
        getErrorMessage(err, "Couldn't publish this shift. Please try again."),
      );
    } finally {
      setPublishing(false);
    }
  }
  async function handleCompleteShift() {
    try {
      await completeShift(shift._id);
      toast.success("Shift completed.");
      await refreshShift();
    } catch (err) {
      toast.error(
        getErrorMessage(err, "Couldn't complete this shift. Please try again."),
      );
    } finally {
    }
  }

  // --- early returns: loading / error ---
  if (loading) {
    return (
      <Layout>
        <PageLoader />
      </Layout>
    );
  }

  if (loadError || !shift) {
    return (
      <Layout>
        <Box sx={{ px: 5, py: 3, textAlign: "left" }}>
          <Alert severity="error" sx={{ mb: 2 }}>
            {loadError ?? "Shift not found."}
          </Alert>
          <Button onClick={() => navigate("/schedules")}>
            Back to Schedules
          </Button>
        </Box>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="shift-details-page">
        <div className="shift-header">
          <h1 className="shift-title">{shift.name}</h1>
          <div className="shift-meta">
            {new Date(shift.startsAt).toLocaleDateString()}

            {" • "}

            {new Date(shift.startsAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}

            {" - "}

            {new Date(shift.endsAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>

          <div className="shift-summary">
            <div className="summary-card">
              <div className="summary-label">Assigned</div>

              <div className="summary-value">{totalAssigned}</div>
            </div>

            <div className="summary-card">
              <div className="summary-label">Required</div>

              <div className="summary-value">{totalRequired}</div>
            </div>

            <div className="summary-card">
              <div className="summary-label">Status</div>

              <div className="summary-value">{shift.status}</div>
            </div>
          </div>
        </div>

        <div className="section-header">
          <h2 className="section-title">Workstation Requirements</h2>

          <div
            style={{
              display: "flex",
              gap: "10px",
            }}
          >
            <button
              className="secondary-btn"
              onClick={openEditShiftModal}
              disabled={publishing}
            >
              Edit Shift
            </button>

            <button
              className="primary-btn"
              onClick={() => {
                setWorkstationTimes(
                  shiftTimesFromDates(shift.startsAt, shift.endsAt),
                );
                setShowWorkstationModal(true);
              }}
            >
              + Add Workstation
            </button>
            {shift.status === "draft" && (
              <button
                className="primary-btn"
                onClick={handlePublishShift}
                disabled={publishing}
                style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
                title={
                  !canPublish
                    ? "All workstation requirements must be fully staffed before publishing."
                    : ""
                }
              >
                {publishing && <CircularProgress size={16} color="inherit" />}
                {publishing ? "Publishing..." : "Publish Shift"}
              </button>
            )}
            {shift.status === "published" && (
              <button
                className="primary-btn"
                onClick={handleCompleteShift}
                style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                Complete Shift
              </button>
            )}
          </div>
        </div>

        <div className="workstation-grid">
          {shift.workstationAssignments?.map((ws) => (
            <div className="workstation-card" key={ws._id}>
              <div className="workstation-header">
                <div className="workstation-name">
                  {ws.workstationId?.name || "Workstation"}
                </div>

                <div className="workstation-header-actions">
                  <span
                    className={`staffing-badge ${
                      ws.assignments?.length >= ws.requiredWorkers
                        ? "full"
                        : ws.assignments?.length > 0
                          ? "partial"
                          : "empty"
                    }`}
                  >
                    {ws.assignments?.length || 0}/{ws.requiredWorkers} Filled
                  </span>

                  <button
                    type="button"
                    className="workstation-action-btn"
                    title="Edit workstation requirement"
                    aria-label="Edit workstation requirement"
                    onClick={() => openEditRequirementModal(ws)}
                  >
                    <FiEdit2 />
                  </button>

                  <button
                    type="button"
                    className="workstation-action-btn danger"
                    title="Remove workstation requirement"
                    aria-label="Remove workstation requirement"
                    onClick={() => setRequirementToDelete(ws)}
                  >
                    <FiTrash2 />
                  </button>
                </div>
              </div>

              <div className="worker-section">
                {ws.assignments.length > 0 && (
                  <div className="worker-section-title">Assigned Workers</div>
                )}

                {ws.assignments.length > 0 ? (
                  ws.assignments.map((assignment) => (
                    <div className="worker-row" key={assignment._id}>
                      <div className="worker-name">
                        {assignment.workerId?.name}
                      </div>

                      <div className="worker-role">
                        {assignment.notes || "Assigned"}
                      </div>

                      <div className="worker-actions">
                        <button
                          type="button"
                          className="worker-icon-btn"
                          title="Edit Assignment"
                          disabled={Boolean(removingId)}
                          onClick={() =>
                            handleEditAssignment(ws._id, assignment)
                          }
                        >
                          <FiEdit2 />
                        </button>

                        {removingId === assignment._id ? (
                          <CircularProgress size={14} />
                        ) : (
                          <button
                            type="button"
                            className="worker-icon-btn danger"
                            title="Remove Assignment"
                            disabled={Boolean(removingId)}
                            onClick={() =>
                              handleRemoveWorker(ws._id, assignment._id)
                            }
                          >
                            <FaTrashAlt />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="empty-state">No workers assigned</div>
                )}
              </div>
              {ws.assignments.length < ws.requiredWorkers && (
                <button
                  className="assign-worker-btn"
                  onClick={() => {
                    setSelectedRequirement(ws);
                    setShowAssignModal(true);
                  }}
                >
                  + Assign Worker
                </button>
              )}
            </div>
          ))}
        </div>
        {showWorkstationModal && (
          <div className="modal-overlay">
            <div className="modal-content">
              <h2>Add Workstation</h2>

              <div className="form-group">
                <label>Workstation</label>

                <select
                  value={selectedWorkstation}
                  onChange={(e) => setSelectedWorkstation(e.target.value)}
                >
                  <option value="">Select Workstation</option>

                  {workstations.map((workstation) => (
                    <option key={workstation._id} value={workstation._id}>
                      {workstation.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Required Workers</label>

                <input
                  type="number"
                  min="1"
                  value={requiredWorkers}
                  onChange={(e) => setRequiredWorkers(e.target.value)}
                />
              </div>

              <ShiftTimeFields
                startLabel="Start"
                values={workstationTimes}
                onChange={(changes) =>
                  setWorkstationTimes({
                    ...workstationTimes,
                    ...changes,
                  })
                }
              />

              <div className="modal-actions">
                <button
                  className="secondary-btn"
                  type="button"
                  onClick={() => setShowWorkstationModal(false)}
                >
                  Cancel
                </button>

                <button
                  className="primary-btn"
                  disabled={saving}
                  onClick={handleAddWorkstation}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  {saving && <CircularProgress size={16} color="inherit" />}
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </div>
        )}
        {showAssignModal && (
          <div className="modal-overlay">
            <div className="modal-content">
              <h2>Assign Worker</h2>

              <div className="form-group">
                <label>Worker</label>

                <select
                  value={selectedWorker}
                  onChange={(e) => setSelectedWorker(e.target.value)}
                >
                  <option value="">Select Worker</option>

                  {workers.map((worker) => (
                    <option key={worker._id} value={worker._id}>
                      {worker.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Break Minutes</label>

                <input
                  type="number"
                  value={breakMinutes}
                  onChange={(e) => setBreakMinutes(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Notes</label>

                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="modal-actions">
                <button
                  className="secondary-btn"
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                >
                  Cancel
                </button>

                <button
                  className="primary-btn"
                  disabled={savingAssignment}
                  onClick={handleAssignWorker}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  {savingAssignment && (
                    <CircularProgress size={16} color="inherit" />
                  )}
                  {savingAssignment ? "Assigning..." : "Assign Worker"}
                </button>
              </div>
            </div>
          </div>
        )}
        {showEditModal && (
          <div className="modal-overlay">
            <div className="modal-content">
              <h2>Edit Shift</h2>

              <div className="form-group">
                <label htmlFor="shift-name">Shift Name</label>

                <input
                  id="shift-name"
                  value={editShift.name}
                  onChange={(e) =>
                    setEditShift({
                      ...editShift,
                      name: e.target.value,
                    })
                  }
                />
              </div>

              <ShiftTimeFields
                values={editShift}
                onChange={(changes) =>
                  setEditShift({
                    ...editShift,
                    ...changes,
                  })
                }
              />

              <div className="form-group">
                <label>Status</label>

                <select
                  value={editShift.status}
                  onChange={(e) =>
                    setEditShift({
                      ...editShift,
                      status: e.target.value,
                    })
                  }
                >
                  {shift.status !== "published" && (
                    <option value="draft">Draft</option>
                  )}

                  <option value="published">Published</option>

                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setShowEditModal(false)}
                >
                  Cancel
                </button>

                <button
                  className="primary-btn"
                  disabled={savingEdit}
                  onClick={handleUpdateShift}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  {savingEdit && <CircularProgress size={16} color="inherit" />}
                  {savingEdit ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </div>
        )}
        {showEditAssignmentModal && (
          <div className="modal-overlay">
            <div className="modal-content">
              <h2>Edit Worker Assignment</h2>

              <div className="form-group">
                <label>Start Time</label>

                <input
                  type="datetime-local"
                  value={assignmentForm.startsAt}
                  onChange={(e) =>
                    setAssignmentForm({
                      ...assignmentForm,
                      startsAt: e.target.value,
                    })
                  }
                />
              </div>

              <div className="form-group">
                <label>End Time</label>

                <input
                  type="datetime-local"
                  value={assignmentForm.endsAt}
                  onChange={(e) =>
                    setAssignmentForm({
                      ...assignmentForm,
                      endsAt: e.target.value,
                    })
                  }
                />
              </div>

              <div className="form-group">
                <label>Break Minutes</label>

                <input
                  type="number"
                  min="0"
                  value={assignmentForm.breakMinutes}
                  onChange={(e) =>
                    setAssignmentForm({
                      ...assignmentForm,
                      breakMinutes: e.target.value,
                    })
                  }
                />
              </div>

              <div className="form-group">
                <label>Status</label>

                <select
                  value={assignmentForm.status}
                  onChange={(e) =>
                    setAssignmentForm({
                      ...assignmentForm,
                      status: e.target.value,
                    })
                  }
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="no_show">No Show</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="form-group">
                <label>Notes</label>

                <input
                  type="text"
                  value={assignmentForm.notes}
                  onChange={(e) =>
                    setAssignmentForm({
                      ...assignmentForm,
                      notes: e.target.value,
                    })
                  }
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={savingAssignment}
                  onClick={() => setShowEditAssignmentModal(false)}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="primary-btn"
                  disabled={savingAssignment}
                  onClick={handleUpdateAssignment}
                >
                  {savingAssignment ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        )}
        {showEditRequirementModal && (
          <div className="modal-overlay">
            <div className="modal-content">
              <h2>Edit Workstation Requirement</h2>

              <div className="form-group">
                <label>Workstation</label>

                <select
                  value={requirementForm.workstationId}
                  onChange={(e) =>
                    setRequirementForm({
                      ...requirementForm,
                      workstationId: e.target.value,
                    })
                  }
                >
                  <option value="">Select Workstation</option>

                  {workstations.map((workstation) => (
                    <option key={workstation._id} value={workstation._id}>
                      {workstation.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Required Workers</label>

                <input
                  type="number"
                  min="1"
                  value={requirementForm.requiredWorkers}
                  onChange={(e) =>
                    setRequirementForm({
                      ...requirementForm,
                      requiredWorkers: e.target.value,
                    })
                  }
                />
              </div>

              <div className="form-group">
                <label>Start Time</label>

                <input
                  type="datetime-local"
                  value={requirementForm.startsAt}
                  onChange={(e) =>
                    setRequirementForm({
                      ...requirementForm,
                      startsAt: e.target.value,
                    })
                  }
                />
              </div>

              <div className="form-group">
                <label>End Time</label>

                <input
                  type="datetime-local"
                  value={requirementForm.endsAt}
                  onChange={(e) =>
                    setRequirementForm({
                      ...requirementForm,
                      endsAt: e.target.value,
                    })
                  }
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={savingRequirement}
                  onClick={() => {
                    setShowEditRequirementModal(false);
                    setEditingRequirement(null);
                  }}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="primary-btn"
                  disabled={savingRequirement}
                  onClick={handleUpdateRequirement}
                >
                  {savingRequirement ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        )}
        <Dialog
          open={Boolean(requirementToDelete)}
          onClose={() => {
            if (!deletingRequirement) {
              setRequirementToDelete(null);
            }
          }}
          maxWidth="xs"
          fullWidth
        >
          <DialogTitle>Remove Workstation Requirement?</DialogTitle>

          <DialogContent>
            <DialogContentText>
              Are you sure you want to remove{" "}
              <strong>
                {requirementToDelete?.workstationId?.name || "this workstation"}
              </strong>{" "}
              from the shift?
            </DialogContentText>

            <DialogContentText sx={{ mt: 2 }}>
              If workers are currently assigned, remove their assignments first
              before deleting this requirement.
            </DialogContentText>
          </DialogContent>

          <DialogActions sx={{ p: 2 }}>
            <Button
              variant="outlined"
              disabled={deletingRequirement}
              onClick={() => setRequirementToDelete(null)}
            >
              Cancel
            </Button>

            <Button
              variant="contained"
              color="error"
              disabled={deletingRequirement}
              onClick={() => handleDeleteRequirement(false)}
            >
              {deletingRequirement ? "Removing..." : "Remove"}
            </Button>
          </DialogActions>
        </Dialog>
      </div>
    </Layout>
  );
}

export default ShiftDetails;
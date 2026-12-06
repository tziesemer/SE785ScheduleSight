import { useEffect, useState } from "react";

import { useNavigate, useParams } from "react-router-dom";
import { Alert, Box, Button, CircularProgress } from "@mui/material";
import "../../styles/schedules.css";
import {
  getShiftById,
  addWorkstationRequirement,
  assignWorker,
  updateShift,
  removeAssignment,
  publishShift,
  completeShift,
} from "../../services/shiftService";
import { getWorkstations } from "../../services/workstationService";
import Layout from "../../components/Layout/Layout";
import PageLoader from "../../components/common/PageLoader";
import { toast } from "react-toastify";

import { getWorkers } from "../../services/workerService";
import { getErrorMessage } from "../../utils/getErrorMessage";
import { FaTrashAlt } from "react-icons/fa";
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
        if (!cancelled) toast.error(getErrorMessage(err, "Couldn't load the workstation list."));
      }
    }

    async function loadWorkerOptions() {
      try {
        const data = await getWorkers();
        if (!cancelled) setWorkers(data || []);
      } catch (err) {
        console.error(err);
        if (!cancelled) toast.error(getErrorMessage(err, "Couldn't load the worker list."));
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
      toast.error(getErrorMessage(err, "Saved, but couldn't refresh the page. Try reloading."));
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
      toast.error(getErrorMessage(err, "Couldn't assign this worker. Please try again."));
    } finally {
      setSavingAssignment(false);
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
      toast.error("Please fill in the shift name, start date and hour, and duration.");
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
      toast.error(getErrorMessage(err, "Couldn't update this shift. Please try again."));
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
      toast.error(`Workstation hours must fall within the shift: ${formatShiftRange(shiftStart, shiftEnd)}`);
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
      toast.error(getErrorMessage(err, "Couldn't add this workstation. Please try again."));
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
      toast.error(getErrorMessage(err, "Couldn't remove this worker. Please try again."));
    } finally {
      setRemovingId(null);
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
      toast.error(getErrorMessage(err, "Couldn't publish this shift. Please try again."));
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
          <Button onClick={() => navigate("/schedules")}>Back to Schedules</Button>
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
                setWorkstationTimes(shiftTimesFromDates(shift.startsAt, shift.endsAt));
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
                <div className="workstation-name">{ws.workstationId?.name}</div>

                <div className="staffing-badge">
                  {ws.assignments.length}/{ws.requiredWorkers} Filled
                </div>
              </div>

              <div className="workstation-stats">
                Required: {ws.requiredWorkers}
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
                      {removingId === assignment._id ? (
                        <CircularProgress size={14} />
                      ) : (
                        <FaTrashAlt
                          className="remove-worker-icon"
                          onClick={() => {
                            // Ignore clicks while another worker is being removed
                            if (removingId) return;
                            handleRemoveWorker(ws._id, assignment._id);
                          }}
                        />
                      )}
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
      </div>
    </Layout>
  );
}

export default ShiftDetails;
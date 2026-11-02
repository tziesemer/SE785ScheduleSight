import { useEffect, useState } from "react";

import { useParams } from "react-router-dom";
import "../../styles/schedules.css";
import {
  getShiftById,
  addWorkstationRequirement,
} from "../../services/shiftService";
import { getWorkstations } from "../../services/workstationService";
import Layout from "../../components/Layout/Layout";
import { toast } from "react-toastify";
import { assignWorker } from "../../services/shiftService";

import { getWorkers } from "../../services/workerService";

function ShiftDetails() {
  const { id } = useParams();

  const [shift, setShift] = useState(null);

  useEffect(() => {
    loadShift();
    loadWorkstations();
    loadWorkers();
  }, []);
  const [showWorkstationModal, setShowWorkstationModal] = useState(false);

  const [workstations, setWorkstations] = useState([]);

  const [selectedWorkstation, setSelectedWorkstation] = useState("");

  const [requiredWorkers, setRequiredWorkers] = useState(1);
  const [workstationStartTime, setWorkstationStartTime] = useState("");

  const [workstationEndTime, setWorkstationEndTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);

  const [workers, setWorkers] = useState([]);

  const [selectedRequirement, setSelectedRequirement] = useState(null);

  const [selectedWorker, setSelectedWorker] = useState("");

  const [breakMinutes, setBreakMinutes] = useState(30);

  const [notes, setNotes] = useState("");

  const [savingAssignment, setSavingAssignment] = useState(false);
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
  async function loadWorkers() {
    try {
      const response = await getWorkers();
      setWorkers(response || []);
    } catch (error) {
      console.error(error);
    }
  }

  async function loadShift() {
    try {
      const data = await getShiftById(id);

      setShift(data);
    } catch (error) {
      console.error(error);
    }
  }
  async function handleAssignWorker() {
    try {
      setSavingAssignment(true);

      await assignWorker(shift._id, selectedRequirement._id, {
        workerId: selectedWorker,

        startsAt: selectedRequirement.startsAt,

        endsAt: selectedRequirement.endsAt,

        breakMinutes: Number(breakMinutes),

        notes,
      });

      toast.success("Worker assigned successfully");

      await loadShift();

      setShowAssignModal(false);

      setSelectedWorker("");

      setNotes("");

      setBreakMinutes(30);
    } catch (error) {
      console.error(error);

      toast.error(error?.response?.data?.message || "Assignment failed");
    } finally {
      setSavingAssignment(false);
    }
  }
  async function handleAddWorkstation() {
    try {
      await addWorkstationRequirement(shift._id, {
        workstationId: selectedWorkstation,

        requiredWorkers: Number(requiredWorkers),

        startsAt: new Date(workstationStartTime).toISOString(),

        endsAt: new Date(workstationEndTime).toISOString(),
      });
      toast.success("Workstation added successfully");
      await loadShift();

      setSelectedWorkstation("");
      setRequiredWorkers(1);

      setWorkstationStartTime("");

      setWorkstationEndTime("");

      setShowWorkstationModal(false);
    } catch (error) {
      console.error(error);
      toast.error("Failed to add workstation");
    } finally {
      setSaving(false);
    }
  }
  const formatForDateTimeLocal = (dateString) => {
    const date = new Date(dateString);

    const offset = date.getTimezoneOffset();

    const localDate = new Date(date.getTime() - offset * 60000);

    return localDate.toISOString().slice(0, 16);
  };
  if (!shift) {
    return <div>Loading...</div>;
  }
  async function loadWorkstations() {
    try {
      const data = await getWorkstations();

      setWorkstations(data);
    } catch (error) {
      console.error(error);
    }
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

          <button
            className="primary-btn"
            onClick={() => {
              setWorkstationStartTime(formatForDateTimeLocal(shift.startsAt));

              setWorkstationEndTime(formatForDateTimeLocal(shift.endsAt));
              setShowWorkstationModal(true);
            }}
          >
            + Add Workstation
          </button>
        </div>

        <div className="workstation-grid">
          {shift.workstationAssignments?.map((ws) => (
            <div className="workstation-card">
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
                <div className="worker-section-title">Assigned Workers</div>

                {ws.assignments.length > 0 ? (
                  ws.assignments.map((assignment) => (
                    <div className="worker-row" key={assignment._id}>
                      <div className="worker-name">
                        {assignment.workerId?.name}
                      </div>

                      <div className="worker-role">
                        {assignment.notes || "Assigned"}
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
              <div className="form-group">
                <label>Start Time</label>

                <input
                  type="datetime-local"
                  value={workstationStartTime}
                  onChange={(e) => setWorkstationStartTime(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>End Time</label>

                <input
                  type="datetime-local"
                  value={workstationEndTime}
                  onChange={(e) => setWorkstationEndTime(e.target.value)}
                />
              </div>
              <div className="modal-actions">
                <button onClick={() => setShowWorkstationModal(false)}>
                  Cancel
                </button>

                <button
                  className="primary-btn"
                  disabled={saving}
                  onClick={handleAddWorkstation}
                >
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
                <button onClick={() => setShowAssignModal(false)}>
                  Cancel
                </button>

                <button
                  className="primary-btn"
                  disabled={savingAssignment}
                  onClick={handleAssignWorker}
                >
                  {savingAssignment ? "Assigning..." : "Assign Worker"}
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

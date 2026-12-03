import { useEffect, useState } from "react";
import { Alert, CircularProgress } from "@mui/material";
import { toast } from "react-toastify";

import {
    getShifts,
    createShift,
} from "../../services/shiftService";
import {
    useNavigate
} from "react-router-dom";
import "../../styles/schedules.css";
import Layout from "../../components/Layout/Layout";
import PageLoader from "../../components/common/PageLoader";
import { getErrorMessage } from "../../utils/getErrorMessage";

function Schedules() {
    const navigate = useNavigate();
    const [shifts, setShifts] = useState([]);

    const [isModalOpen, setIsModalOpen] = useState(false);

    // --- loading / error state ---
    const [loading, setLoading] = useState(true); // the shift list is loading
    const [error, setError] = useState(null); // the shift list failed to load
    const [creating, setCreating] = useState(false); // the Create button is saving

    const [formData, setFormData] = useState({
        name: "",
        date: "",
        startTime: "",
        endTime: "",
    });

    const [reloadKey, setReloadKey] = useState(0);
    const reload = () => setReloadKey((k) => k + 1);

    // --- load the next 30 days of shifts (again whenever reload() is called) ---
    useEffect(() => {
        async function loadShifts() {
            setLoading(true);
            setError(null);
            try {
                const start = new Date();
                start.setHours(0, 0, 0, 0);

                const end = new Date();
                end.setDate(end.getDate() + 30);

                const response = await getShifts(start.toISOString(), end.toISOString());
                response.sort((a, b) => new Date(b.startsAt) - new Date(a.startsAt));
                setShifts(response || []);
            } catch (err) {
                console.error(err);
                setError(getErrorMessage(err, "Couldn't load shifts."));
            } finally {
                setLoading(false);
            }
        }
        loadShifts();
    }, [reloadKey]);

    const resetForm = () => {
        setFormData({
            name: "",
            date: "",
            startTime: "",
            endTime: "",
        });
    };

    const handleCreateShift = async () => {
        if (!formData.name.trim() || !formData.date || !formData.startTime || !formData.endTime) {
            toast.error("Please fill in the shift name, date, start time, and end time.");
            return;
        }

        const startsAt = new Date(`${formData.date}T${formData.startTime}`);
        const endsAt = new Date(`${formData.date}T${formData.endTime}`);

        if (endsAt <= startsAt) {
            toast.error("End time must be after start time.");
            return;
        }

        setCreating(true);
        try {
            await createShift({
                name: formData.name.trim(),
                startsAt: startsAt.toISOString(),
                endsAt: endsAt.toISOString(),
                timezone: "America/New_York",
            });

            toast.success("Shift created.");
            resetForm();
            setIsModalOpen(false);
            reload();
        } catch (err) {
            console.error(err);
            toast.error(getErrorMessage(err, "Couldn't create this shift. Please try again."));
        } finally {
            setCreating(false);
        }
    };

    return (
        <Layout>
            <div className="schedule-page">
                <div className="page-header">
                    <h1 className="page-title">
                        Schedules
                    </h1>

                <button
                    className="primary-btn"
                    onClick={() =>
                        setIsModalOpen(true)
                    }
                >
                    + Create Shift
                </button>
            </div>

            {loading && <PageLoader />}
            {!loading && error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {!loading && !error && (
            <table className="schedule-table">
                <thead>
                    <tr>
                        <th>Shift</th>
                        <th>Date</th>
                        <th>Start</th>
                        <th>End</th>
                        <th>Status</th>
                        <th>Workstations</th>
                    </tr>
                </thead>

                <tbody>
                    {shifts.map((shift) => (
                        <tr key={shift._id}>
                            <td>

                                <button
                                    className="link-button"
                                    onClick={() =>
                                        navigate(
                                            `/shift/${shift._id}`
                                        )
                                    }
                                >
                                    {shift.name}
                                </button>

                            </td>

                            <td>
                                {new Date(
                                    shift.startsAt
                                ).toLocaleDateString()}
                            </td>

                            <td>
                                {new Date(
                                    shift.startsAt
                                ).toLocaleTimeString(
                                    [],
                                    {
                                        hour:
                                            "2-digit",
                                        minute:
                                            "2-digit",
                                    }
                                )}
                            </td>

                            <td>
                                {new Date(
                                    shift.endsAt
                                ).toLocaleTimeString(
                                    [],
                                    {
                                        hour:
                                            "2-digit",
                                        minute:
                                            "2-digit",
                                    }
                                )}
                            </td>

                            <td style={{ textTransform: "capitalize" }}>
                                {shift.status}
                            </td>
                            <td>
                                {shift.workstationAssignments?.map(
                                    (ws) => (
                                        <div
                                            key={ws._id}
                                            style={{
                                                marginBottom:
                                                    "10px",
                                            }}
                                        >
                                            <strong>
                                                {
                                                    ws
                                                        .workstationId
                                                        ?.name
                                                }
                                            </strong>

                                            <div>
                                                Required:
                                                {" "}
                                                {
                                                    ws.requiredWorkers
                                                }
                                            </div>

                                            <div>
                                                Assigned:
                                                {" "}
                                                {
                                                    ws
                                                        .assignments
                                                        ?.length ||
                                                    0
                                                }
                                            </div>

                                            {ws.assignments?.map(
                                                (
                                                    assignment
                                                ) => (
                                                    <div
                                                        key={
                                                            assignment._id
                                                        }
                                                    >
                                                        •
                                                        {" "}
                                                        {
                                                            assignment
                                                                .workerId
                                                                ?.name
                                                        }
                                                    </div>
                                                )
                                            )}
                                        </div>
                                    )
                                )}
                            </td>
                        </tr>
                    ))}

                    {shifts.length === 0 && (
                        <tr>
                            <td colSpan={6} style={{ textAlign: "center" }}>
                                No shifts in the next 30 days. Click "+ Create Shift" to add one.
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
            )}

            {isModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <h2>
                            Create Shift
                        </h2>

                        <div className="form-group">
                            <label>
                                Shift Name
                            </label>

                            <input
                                value={formData.name}
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        name:
                                            e.target.value,
                                    })
                                }
                            />
                        </div>

                        <div className="form-group">
                            <label>Date</label>

                            <input
                                type="date"
                                value={
                                    formData.date
                                }
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        date:
                                            e.target.value,
                                    })
                                }
                            />
                        </div>

                        <div className="form-group">
                            <label>
                                Start Time
                            </label>

                            <input
                                type="time"
                                value={
                                    formData.startTime
                                }
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        startTime:
                                            e.target.value,
                                    })
                                }
                            />
                        </div>

                        <div className="form-group">
                            <label>
                                End Time
                            </label>

                            <input
                                type="time"
                                value={
                                    formData.endTime
                                }
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        endTime:
                                            e.target.value,
                                    })
                                }
                            />
                        </div>

                        <div className="modal-actions">
                            <button
                                disabled={creating}
                                className="secondary-btn"
                                type="button"
                                onClick={() => {
                                    resetForm();
                                    setIsModalOpen(false);
                                }}
                            >
                                Cancel
                            </button>

                            <button
                                disabled={creating}
                                className="primary-btn"
                                onClick={handleCreateShift}
                                style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
                            >
                                {creating && <CircularProgress size={16} color="inherit" />}
                                {creating ? "Creating..." : "Create"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    </Layout>
    );
}

export default Schedules;
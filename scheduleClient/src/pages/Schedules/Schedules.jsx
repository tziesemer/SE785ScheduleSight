import { useEffect, useState } from "react";
import { Alert, Box, CircularProgress, IconButton, Tooltip, Typography } from "@mui/material";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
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
import { getWeekRange } from "../../utils/workerHours";
import { getErrorMessage } from "../../utils/getErrorMessage";
import ShiftTimeFields from "../../components/common/ShiftTimeFields";
import { EMPTY_SHIFT_TIMES, buildShiftTimes } from "../../utils/shiftTime"

const EMPTY_FORM = {
    name: "",
    ...EMPTY_SHIFT_TIMES,
};

const ACTIONABLE_STATUSES = new Set(["draft", "published", "in_progress"]);

function formatUtcDate(iso) {
    return new Date(iso).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
    });
}

function Schedules() {
    const navigate = useNavigate();
    const [shifts, setShifts] = useState([]);
    const [weekOffset, setWeekOffset] = useState(0);

    const [isModalOpen, setIsModalOpen] = useState(false);

    // --- loading / error state ---
    const [loading, setLoading] = useState(true); // the shift list is loading
    const [error, setError] = useState(null); // the shift list failed to load
    const [creating, setCreating] = useState(false); // the Create button is saving

    const [formData, setFormData] = useState(EMPTY_FORM);

    const [reloadKey, setReloadKey] = useState(0);
    const reload = () => setReloadKey((k) => k + 1);

    const { start: weekStart, end: weekEnd } = getWeekRange(weekOffset);
    const weekLabel = `${formatUtcDate(weekStart)} - ${formatUtcDate(weekEnd)}`;
    const weekTitle =
        weekOffset === 0
            ? "This week"
            : weekOffset === -1
              ? "Last week"
              : weekOffset === 1
                ? "Next week"
                : "Week of";

    // --- load the next 30 days of shifts (again whenever reload() is called) ---
    useEffect(() => {
        let cancelled = false;

        async function loadShifts() {
            setLoading(true);
            setError(null);
            try {
                const { start, end } = getWeekRange(weekOffset);
                const response = await getShifts(start, end);
                if (cancelled) return;

                const activeShifts = (response || [])
                    .filter((shift) => ACTIONABLE_STATUSES.has(shift.status))
                    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));

                setShifts(activeShifts);
            } catch (err) {
                console.error(err);
                if (!cancelled) {
                    setError(getErrorMessage(err, "Couldn't load shifts."));
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        loadShifts();

        return () => {
            cancelled = true;
        };
    }, [weekOffset, reloadKey]);

    const resetForm = () => {
        setFormData(EMPTY_FORM);
    };

    const handleCreateShift = async () => {
        const times = buildShiftTimes(formData);

        if (!formData.name.trim() || !times) {
            toast.error("Please fill in the shift name, start date and hour, and duration.");
            return;
        }

        setCreating(true);
        try {
            await createShift({
                name: formData.name.trim(),
                startsAt: times.startsAt.toISOString(),
                endsAt: times.endsAt.toISOString(),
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

                    <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                            <Tooltip title="Previous week">
                                <IconButton size="small" onClick={() => setWeekOffset((w) => w - 1)}>
                                    <FiChevronLeft />
                                </IconButton>
                            </Tooltip>

                            <Box sx={{ textAlign: "center", minWidth: 130 }}>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                    {weekTitle}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {weekLabel}
                                </Typography>
                            </Box>

                            <Tooltip title="Next week">
                                <IconButton size="small" onClick={() => setWeekOffset((w) => w + 1)}>
                                    <FiChevronRight />
                                </IconButton>
                            </Tooltip>

                            {weekOffset !== 0 && (
                                <button
                                    type="button"
                                    className="secondary-btn"
                                    onClick={() => setWeekOffset(0)}
                                >
                                    Today
                                </button>
                            )}
                        </Box>

                        <button
                            className="primary-btn"
                            onClick={() => setIsModalOpen(true)}
                        >
                            + Create Shift
                        </button>
                    </Box>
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
                                {shift.status.replace("_", " ")}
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
                                No active (draft, published, or in-progress) shifts for this week. Click "+ Create Shift" to add one.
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
                            <label htmlFor="shift-name">Shift Name</label>

                            <input
                                id="shift-name"
                                value={formData.name}
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        name: e.target.value,
                                    })
                                }
                            />
                        </div>

                        <ShiftTimeFields
                            values={formData}
                            onChange={(changes) =>
                                setFormData({
                                    ...formData,
                                    ...changes,
                                })
                            }
                        />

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
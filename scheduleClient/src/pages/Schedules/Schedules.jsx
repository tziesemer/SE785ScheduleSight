import { useEffect, useState } from "react";

import {
    getShifts,
    createShift,
} from "../../services/shiftService";
import {
    useNavigate
} from "react-router-dom";
import "../../styles/schedules.css";
import Layout from "../../components/Layout/Layout";
function Schedules() {
    const navigate = useNavigate();
    const [shifts, setShifts] =
        useState([]);

    const [isModalOpen, setIsModalOpen] =
        useState(false);

    const [loading, setLoading] =
        useState(false);

    const [formData, setFormData] =
        useState({
            name: "",
            date: "",
            startTime: "",
            endTime: "",
        });

    useEffect(() => {
        loadShifts();
    }, []);

    const loadShifts = async () => {
        try {
            const start = new Date();
            start.setHours(0, 0, 0, 0);

            const end = new Date();
            end.setDate(end.getDate() + 30);

            const response =
                await getShifts(
                    start.toISOString(),
                    end.toISOString()
                );

            setShifts(response || []);
        } catch (error) {
            console.error(error);
        }
    };

    const resetForm = () => {
        setFormData({
            name: "",
            date: "",
            startTime: "",
            endTime: "",
        });
    };

    const handleCreateShift =
        async () => {
            try {
                setLoading(true);

                const startsAt =
                    new Date(
                        `${formData.date}T${formData.startTime}`
                    );

                const endsAt =
                    new Date(
                        `${formData.date}T${formData.endTime}`
                    );

                await createShift({
                    name: formData.name,
                    startsAt:
                        startsAt.toISOString(),
                    endsAt:
                        endsAt.toISOString(),
                    timezone:
                        "America/New_York",
                });

                await loadShifts();

                resetForm();

                setIsModalOpen(false);
            } catch (error) {
                console.error(error);
            } finally {
                setLoading(false);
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

            <table className="schedule-table">
                <thead>
                    <tr>
                        <th>Shift</th>
                        <th>Date</th>
                        <th>Start</th>
                        <th>End</th>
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
                </tbody>
            </table>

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
                            <button className="secondary-btn"
                            type="button"
                                onClick={() => {
                                    resetForm();
                                    setIsModalOpen(
                                        false
                                    );
                                }}
                            >
                                Cancel
                            </button>

                            <button
                                disabled={
                                    loading
                                }
                                className="primary-btn"
                                onClick={
                                    handleCreateShift
                                }
                            >
                                {loading
                                    ? "Creating..."
                                    : "Create"}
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
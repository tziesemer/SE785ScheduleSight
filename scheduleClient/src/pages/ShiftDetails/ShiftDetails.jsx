import {
    useEffect,
    useState
} from "react";

import {
    useParams
} from "react-router-dom";
import "../../styles/schedules.css";
import {
    getShiftById,
    addWorkstationRequirement
} from "../../services/shiftService";
import {
    getWorkstations,
} from "../../services/workstationService";
import Layout from "../../components/Layout/Layout";
function ShiftDetails() {

    const { id } =
        useParams();

    const [shift, setShift] =
        useState(null);

    useEffect(() => {

        loadShift();
        loadWorkstations();
        
    }, []);
    const [isModalOpen, setIsModalOpen] =
        useState(false);

    const [workstations, setWorkstations] =
        useState([]);

    const [selectedWorkstation, setSelectedWorkstation] =
        useState("");

    const [requiredWorkers, setRequiredWorkers] =
        useState(1);
    const totalRequired =
        shift?.workstationAssignments?.reduce(
            (sum, ws) =>
                sum + ws.requiredWorkers,
            0
        ) || 0;

    const totalAssigned =
        shift?.workstationAssignments?.reduce(
            (sum, ws) =>
                sum + ws.assignments.length,
            0
        ) || 0;
    async function loadShift() {

        try {

            const data =
                await getShiftById(id);

            setShift(data);

        }
        catch (error) {

            console.error(error);

        }

    }
    async function handleAddWorkstation() {
        try {
            await addWorkstationRequirement(
                shift._id,
                selectedWorkstation,
                Number(requiredWorkers)
            );

            await loadShift();

            setSelectedWorkstation("");
            setRequiredWorkers(1);
            setIsModalOpen(false);
        } catch (error) {
            console.error(error);
        }
    }
    if (!shift) {
        return <div>Loading...</div>;
    }
    async function loadWorkstations() {
        try {
            const data =
                await getWorkstations();

            setWorkstations(data);
        } catch (error) {
            console.error(error);
        }
    }
    return (
        <Layout>
            <div className="shift-details-page">

                <div className="shift-header">

                    <h1 className="shift-title">
                        {shift.name}
                    </h1>

                    <div className="shift-meta">

                        {new Date(
                            shift.startsAt
                        ).toLocaleDateString()}

                        {" • "}

                        {new Date(
                            shift.startsAt
                        ).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                        })}

                        {" - "}

                        {new Date(
                            shift.endsAt
                        ).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                        })}

                    </div>

                    <div className="shift-summary">

                        <div className="summary-card">
                            <div className="summary-label">
                                Assigned
                            </div>

                            <div className="summary-value">
                                {totalAssigned}
                            </div>
                        </div>

                        <div className="summary-card">
                            <div className="summary-label">
                                Required
                            </div>

                            <div className="summary-value">
                                {totalRequired}
                            </div>
                        </div>

                        <div className="summary-card">
                            <div className="summary-label">
                                Status
                            </div>

                            <div className="summary-value">
                                {shift.status}
                            </div>
                        </div>

                    </div>

                </div>

                <div className="section-header">

                    <h2 className="section-title">
                        Workstation Requirements
                    </h2>

                    <button
                        className="primary-btn"
                        onClick={() => setIsModalOpen(true)}
                    >
                        + Add Workstation
                    </button>

                </div>

                <div className="workstation-grid">

                    {shift.workstationAssignments?.map(
                        (ws) => (

                            <div
                                key={ws._id}
                                className="workstation-card"
                            >

                                <div className="workstation-name">
                                    {
                                        ws.workstationId?.name
                                    }
                                </div>

                                <div className="workstation-stats">

                                    Required:
                                    {" "}
                                    {ws.requiredWorkers}

                                    <br />

                                    Assigned:
                                    {" "}
                                    {ws.assignments.length}

                                </div>

                                {ws.assignments.length > 0 ? (

                                    ws.assignments.map(
                                        (assignment) => (

                                            <div
                                                className="worker-chip"
                                                key={
                                                    assignment._id
                                                }
                                            >
                                                {
                                                    assignment
                                                        .workerId?.name
                                                }
                                            </div>

                                        )
                                    )

                                ) : (

                                    <div className="empty-state">
                                        Understaffed
                                    </div>

                                )}

                            </div>

                        )
                    )}

                </div>
                {isModalOpen && (
                    <div className="modal-overlay">
                        <div className="modal-content">

                            <h2>Add Workstation</h2>

                            <div className="form-group">
                                <label>Workstation</label>

                                <select
                                    value={selectedWorkstation}
                                    onChange={(e) =>
                                        setSelectedWorkstation(
                                            e.target.value
                                        )
                                    }
                                >
                                    <option value="">
                                        Select Workstation
                                    </option>

                                    {workstations.map(
                                        (workstation) => (
                                            <option
                                                key={workstation._id}
                                                value={workstation._id}
                                            >
                                                {workstation.name}
                                            </option>
                                        )
                                    )}
                                </select>
                            </div>

                            <div className="form-group">
                                <label>
                                    Required Workers
                                </label>

                                <input
                                    type="number"
                                    min="1"
                                    value={requiredWorkers}
                                    onChange={(e) =>
                                        setRequiredWorkers(
                                            e.target.value
                                        )
                                    }
                                />
                            </div>

                            <div className="modal-actions">
                                <button
                                    onClick={() =>
                                        setIsModalOpen(false)
                                    }
                                >
                                    Cancel
                                </button>

                                <button
                                    className="primary-btn"
                                    onClick={
                                        handleAddWorkstation
                                    }
                                >
                                    Save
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
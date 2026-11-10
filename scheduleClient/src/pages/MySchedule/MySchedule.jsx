import Layout from "../../components/Layout/Layout";
import "./MySchedule.css";

function MySchedule() {
    const upcomingAssignments = [
        {
            id: 1,
            workstation: "Dock",
            date: "Nov 04, 2026",
            time: "8:00 AM - 4:00 PM",
        },
        {
            id: 2,
            workstation: "Packing Station 1",
            date: "Nov 05, 2026",
            time: "10:00 AM - 2:00 PM",
        },
        {
            id: 3,
            workstation: "Basement",
            date: "Nov 06, 2026",
            time: "9:00 AM - 1:00 PM",
        },
    ];

    return (
        <Layout>

            <div className="my-schedule-page">

                <div className="page-header">

                    <h1>My Schedule</h1>

                    <div className="schedule-summary">
                        3 Upcoming Assignments
                    </div>

                </div>

                <div className="assignment-grid">

                    {upcomingAssignments.map(
                        (assignment) => (

                            <div
                                key={assignment.id}
                                className="assignment-card"
                            >

                                <div className="assignment-workstation">
                                    {assignment.workstation}
                                </div>

                                <div className="assignment-date">
                                    {assignment.date}
                                </div>

                                <div className="assignment-time">
                                    {assignment.time}
                                </div>

                            </div>

                        )
                    )}

                </div>

            </div>

        </Layout>
    );
}

export default MySchedule;

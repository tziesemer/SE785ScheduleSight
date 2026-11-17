import { useEffect, useState } from "react";

import dayjs from "dayjs";

import Layout from "../../components/Layout/Layout";

import { getShifts } from "../../services/shiftService";
import { useNavigate } from "react-router-dom";
import "./WeeklyShiftBoard.css";

function WeeklyShiftBoard() {
  const [shifts, setShifts] = useState([]);

  const [selectedWeek, setSelectedWeek] = useState(dayjs());
  const navigate = useNavigate();
  useEffect(() => {
    loadWeek();
  }, [selectedWeek]);

  async function loadWeek() {
    try {
      const start = selectedWeek.startOf("week").toDate();

      const end = selectedWeek.endOf("week").toDate();

      const response = await getShifts(start.toISOString(), end.toISOString());

      setShifts(response || []);
    } catch (error) {
      console.error(error);
    }
  }

  const weekDays = [];

  for (let i = 0; i < 7; i++) {
    weekDays.push(selectedWeek.startOf("week").add(i, "day"));
  }

  const shiftsForDay = (day) => {
    return shifts.filter(
      (shift) =>
        dayjs(shift.startsAt).format("YYYY-MM-DD") === day.format("YYYY-MM-DD"),
    );
  };

  return (
    <Layout>
      <div className="weekly-page">
        <div className="weekly-header">
          <h1>Weekly Shift Board</h1>

          <div className="week-controls">
            <button
              className="secondary-btn"
              onClick={() => setSelectedWeek(selectedWeek.subtract(1, "week"))}
            >
              Previous
            </button>

            <div className="week-title">
              Week of {selectedWeek.startOf("week").format("MMM D")}
            </div>

            <button
              className="secondary-btn"
              onClick={() => setSelectedWeek(selectedWeek.add(1, "week"))}
            >
              Next
            </button>
          </div>
        </div>

        <div className="week-grid">
          {weekDays.map((day) => (
            <div key={day.format()} className="day-column">
              <div className="day-header">
                <div>{day.format("ddd")}</div>

                <div>{day.format("MMM D")}</div>
              </div>

              {shiftsForDay(day).map((shift) => {
                const assigned = shift.workstationAssignments?.reduce(
                  (total, ws) => total + ws.assignments.length,
                  0,
                );

                const required = shift.workstationAssignments?.reduce(
                  (total, ws) => total + ws.requiredWorkers,
                  0,
                );

                return (
                  <div
                    key={shift._id}
                    className="shift-card clickable"
                    onClick={() => navigate(`/shift/${shift._id}`)}
                  >
                    <div className="shift-name">{shift.name}</div>

                    <div className="shift-time">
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

                    <div
                      className={
                        assigned === required
                          ? "staffing full"
                          : "staffing partial"
                      }
                    >
                      {assigned}/{required} Filled
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </Layout>
  );
}

export default WeeklyShiftBoard;

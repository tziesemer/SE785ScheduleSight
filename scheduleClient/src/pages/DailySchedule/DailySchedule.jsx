import { useEffect, useState } from "react";
import Layout from "../../components/Layout/Layout";
import { getShifts } from "../../services/shiftService";
import "./DailySchedule.css";
import dayjs from "dayjs";
import { Alert, Box, Typography, } from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";

import PageLoader from "../../components/common/PageLoader";
import { getErrorMessage } from "../../utils/getErrorMessage";

function DailySchedule() {
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedDate, setSelectedDate] = useState(dayjs());

  useEffect(() => {
    let cancelled = false;

    async function loadSchedule() {
      setLoading(true);
      setError(null);
      try {
        const start = selectedDate.startOf("day").toDate();
        const end = selectedDate.endOf("day").toDate();

        const response = await getShifts(start.toISOString(), end.toISOString());
        if (!cancelled) setShifts(response || []);
      } catch (err) {
        console.error(err);
        if (!cancelled) setError(getErrorMessage(err, "Couldn't load the schedule for this day."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadSchedule();

    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  return (
    <Layout>
      <div className="daily-page">
        <div className="daily-header">
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 4,
            }}
          >
            <Box>
              <Typography variant="h4" fontWeight={700}>
                Daily Workstation Schedule
              </Typography>

              <Typography variant="body2" color="text.secondary">
                {selectedDate.format("dddd, MMMM D, YYYY")}
              </Typography>
            </Box>

            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <DatePicker
                label="Select Date"
                value={selectedDate}
                onChange={(newValue) => setSelectedDate(newValue)}
                slotProps={{
                  textField: {
                    size: "small",
                    sx: {
                      width: 240,
                    },
                  },
                }}
              />
            </LocalizationProvider>
          </Box>
        </div>

        {loading && <PageLoader />}
        {!loading && error && <Alert severity="error">{error}</Alert>}
        {!loading && !error && shifts.length === 0 && (
          <Alert severity="info">No shifts scheduled for this day.</Alert>
        )}
        {!loading && !error &&
          shifts.map((shift) => (
            <div key={shift._id} className="shift-block">
              <h2>{shift.name}</h2>

              {shift.workstationAssignments?.map((ws) => (
                <div key={ws._id} className="workstation-section">
                  <div className="workstation-title">
                    <span>{ws.workstationId?.name}</span>

                    <span>
                      {ws.assignments.length}/{ws.requiredWorkers}
                    </span>
                  </div>

                  {ws.assignments.length > 0 ? (
                    ws.assignments.map((assignment) => (
                      <div key={assignment._id} className="assignment-row">
                        <span>{assignment.workerId?.name}</span>

                        <span>
                          {new Date(assignment.startsAt).toLocaleTimeString(
                            [],
                            {
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}

                          {" - "}

                          {new Date(assignment.endsAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="understaffed">No workers assigned</div>
                  )}

                  {ws.assignments.length < ws.requiredWorkers && (
                    <div className="understaffed">
                      Missing {ws.requiredWorkers - ws.assignments.length}{" "}
                      worker(s)
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
      </div>
    </Layout>
  );
}

export default DailySchedule;

import { useEffect, useState } from "react";
import Layout from "../../components/Layout/Layout";
import { getShifts } from "../../services/shiftService";
import "./DailySchedule.css";
import dayjs from "dayjs";
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  Paper,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
function DailySchedule() {
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
const [selectedDate, setSelectedDate] = useState(dayjs());
  useEffect(() => {
    loadSchedule();
  }, [selectedDate]);

  async function loadSchedule() {
    try {
const start = selectedDate.startOf("day").toDate();

const end = selectedDate.endOf("day").toDate();

      start.setHours(0, 0, 0, 0);

      end.setHours(23, 59, 59, 999);

      const response = await getShifts(start.toISOString(), end.toISOString());
        setLoading(false);
      setShifts(response || []);
    } catch (error) {
      console.error(error);
      setLoading(false);
    }
  }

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

        {loading && <p>Loading...</p>}
        {!loading && shifts.length === 0 && (
          <Alert severity="info">No shifts scheduled for this day.</Alert>
        )}
        {!loading &&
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

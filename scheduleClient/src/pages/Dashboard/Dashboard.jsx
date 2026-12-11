import { useEffect, useState } from "react";

import {
  Alert,
  Box,
  Card,
  CardContent,
  CircularProgress,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from "@mui/material";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

import Layout from "../../components/Layout/Layout";

import { getDashboardData } from "../../services/dashboardService";
import { useNavigate } from "react-router-dom";
function Dashboard() {
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState(null);
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [analyticsRange, setAnalyticsRange] = useState(30);
  useEffect(() => {
    load();
  }, [analyticsRange]);

  async function load() {
    try {
      setLoading(true);
      
      let start;
      let end;
      let status;

      if(analyticsRange === "week") {
        start = new Date();
        start.setHours(0, 0, 0, 0);

        end = new Date(start);
        end.setDate(start.getDate() + 7);

        status = "published";
      } else {
        end = new Date();

        start = new Date();
        start.setDate(end.getDate() - analyticsRange);
      }

      const data = await getDashboardData(
        start.toISOString(),
        end.toISOString(),
        status,
      );

      setDashboard(data);
    } catch (error) {
      console.error(error);

      setError("Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <Layout>
        <Box p={4}>
          <CircularProgress />
        </Box>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
        <Box p={4}>
          <Alert severity="error">{error}</Alert>
        </Box>
      </Layout>
    );
  }

  const workers = dashboard.workers || [];

  const shifts = dashboard.shifts || [];

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const upcomingShifts = shifts.filter(
    (shift) => new Date(shift.startsAt) >= startOfToday,
  );

  const workstations = dashboard.workstations || [];

  const stats = dashboard.workerStats || {};

  const workerChartData = Object.values(stats).map((worker) => ({
    name: worker.workerName,
    hours: worker.hoursWorked,
  }));

  const workstationMap = {};

  Object.values(stats).forEach((worker) => {
    Object.entries(worker.workstationsWorked || {}).forEach(([name, value]) => {
      if (!workstationMap[name]) {
        workstationMap[name] = 0;
      }

      workstationMap[name] += value.hoursAtStation;
    });
  });

  const workstationChartData = Object.entries(workstationMap).map(
    ([name, hours]) => ({
      name,
      hours,
    }),
  );

  const alerts = [];

  upcomingShifts.forEach((shift) => {
    shift.workstationAssignments?.forEach((station) => {
      const assigned = station.assignments?.length || 0;

      const required = station.requiredWorkers || 0;

      if (assigned < required) {
        alerts.push({
          shift: shift.name,
          shiftId: shift._id,
          workstation: station.workstationId?.name,
          missing: required - assigned,
        });
      }
    });
  });

  return (
    <Layout>
      <Box
        sx={{
          p: 4,
        }}
      >
        <Box sx={{ mb: 6 }}>
          <Typography variant="h3" fontWeight={700} gutterBottom>
            Operations Dashboard
          </Typography>
        </Box>

        {/* KPI CARDS */}

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(4,1fr)",
            gap: 3,
            mb: 6,
          }}
        >
          <StatCard
            title="Active Workers"
            value={workers.length}
            bgColor="linear-gradient(135deg,#eff6ff,#dbeafe)"
            valueColor="#2563eb"
          />

          <StatCard
            title="Upcoming Shifts"
            value={upcomingShifts.length}
            bgColor="linear-gradient(135deg,#f0fdf4,#dcfce7)"
            valueColor="#16a34a"
          />

          <StatCard
            title="Workstations"
            value={workstations.length}
            bgColor="linear-gradient(135deg,#faf5ff,#f3e8ff)"
            valueColor="#9333ea"
          />

          <StatCard
            title="Staffing Alerts"
            value={alerts.length}
            bgColor="linear-gradient(135deg,#fef2f2,#fee2e2)"
            valueColor="#dc2626"
          />
        </Box>

        {/* CHARTS */}
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            mb: 3,
            mt: 2,
          }}
        >
          <Box>
            <Typography variant="h5" fontWeight={700}>
              Workforce Analytics
            </Typography>
          </Box>

          <FormControl
            size="small"
            sx={{
              minWidth: 180,
            }}
          >
            <InputLabel>Time Range</InputLabel>

            <Select
              value={analyticsRange}
              label="Time Range"
              onChange={(e) => setAnalyticsRange(e.target.value)}
            >
              <MenuItem value="week">Current Week</MenuItem>

              <MenuItem value={7}>Last 7 Days</MenuItem>

              <MenuItem value={30}>Last 30 Days</MenuItem>

              <MenuItem value={90}>Last 90 Days</MenuItem>
            </Select>
          </FormControl>
        </Box>
        <Box>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "1fr",
              gap: 4,
            }}
          >
            <Card>
              <CardContent>
                <Typography variant="h5" fontWeight={700} mb={3}>
                  Workforce Utilization
                </Typography>
                <Typography variant="body2" sx={{mt: 1, mb: 1}} color="text.secondary" mb={2}>
                  Scheduled hours assigned to workers.
                </Typography>

                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={workerChartData}>
                    <CartesianGrid />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />

                    <Bar dataKey="hours" fill="#1976d2" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardContent>
                <Typography variant="h5" fontWeight={700} mb={3}>
                  Workstation Utilization
                </Typography>
                <Typography variant="body2" sx={{mt: 1, mb: 1}} color="text.secondary" mb={2}>
                  Total hours scheduled across workstations.
                </Typography>

                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={workstationChartData}>
                    <CartesianGrid />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />

                    <Bar dataKey="hours" fill="#16a34a" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </Box>
        </Box>
        {/* STAFFING ALERTS */}

        <Typography
          sx={{
            marginTop: 3,
            marginBottom: 2,
          }}
          variant="h5"
          fontWeight={700}
          mb={2}
        >
          Staffing Alerts
        </Typography>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))",
            gap: 2,
          }}
        >
          {alerts.length === 0 && (
            <Card
              sx={{
                borderRadius: 4,
                background: "linear-gradient(135deg,#f0fdf4,#dcfce7)",
              }}
            >
              <CardContent>
                <Typography fontWeight={700}>✅ Fully Staffed</Typography>

                <Typography color="text.secondary">
                  No staffing shortages detected.
                </Typography>
              </CardContent>
            </Card>
          )}

          {alerts.map((alert, index) => (
            <Card
              onClick={() => navigate(`/shift/${alert.shiftId}`)}
              sx={{
                cursor: "pointer",

                borderLeft: "5px solid #f59e0b",

                transition: "all .2s ease",

                "&:hover": {
                  transform: "translateY(-2px)",

                  boxShadow: "0 10px 30px rgba(0,0,0,0.08)",
                },
              }}
            >
              <CardContent>
                <Typography fontWeight={700} mb={1}>
                  ⚠ {alert.workstation}
                </Typography>

                <Typography variant="body2" color="text.secondary">
                  Shift: {alert.shift}
                </Typography>

                <Typography sx={{ mt: 1 }}>
                  Missing <strong>{alert.missing}</strong> worker(s)
                </Typography>
              </CardContent>
            </Card>
          ))}
        </Box>
      </Box>
    </Layout>
  );
}

function StatCard({ title, value, bgColor, valueColor }) {
  return (
    <Card
      sx={{
        background: bgColor,
        borderRadius: "20px",
        boxShadow: "0 10px 30px rgba(0,0,0,0.04)",
        border: "1px solid rgba(255,255,255,0.6)",
      }}
    >
      <CardContent sx={{ p: 3 }}>
        <Typography
          sx={{
            color: valueColor,
            fontWeight: 700,
            fontSize: 42,
            lineHeight: 1,
            mb: 1,
          }}
        >
          {value}
        </Typography>

        <Typography
          sx={{
            color: "#64748b",
            fontWeight: 500,
          }}
        >
          {title}
        </Typography>
      </CardContent>
    </Card>
  );
}

export default Dashboard;

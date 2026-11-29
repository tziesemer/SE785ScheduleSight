import {
  BrowserRouter,
  Routes,
  Route,
} from "react-router-dom";

import Login from "./pages/Login/Login";
import MyShifts from "./pages/MyShifts/MyShifts";
import Today from "./pages/Today/Today";
import Workers from "./pages/Workers/Workers";
import WorkerProfile from "./pages/Workers/WorkerProfile";
import Workstations from "./pages/Workstations/Workstations";
import RoleGuard from "./routes/RoleGuard";
import { MANAGER_ROLES, WORKER_ROLES } from "./utils/roles";
import DailySchedule from "./pages/DailySchedule/DailySchedule";
import AuthGuard from "./routes/AuthGuard";
import ShiftDetails from "./pages/ShiftDetails/ShiftDetails";
import Schedules from "./pages/Schedules/Schedules";
import ChangePassword from "./pages/ChangePassword/ChangePassword";
import MySchedule from "./pages/MySchedule/MySchedule";
import WeeklyShiftBoard from "./pages/WeeklyShiftBoard/WeeklyShiftBoard";
import Requests from "./pages/Requests/Requests";
import Managers from "./pages/Managers/Managers";
import Dashboard from "./pages/Dashboard/Dashboard";
// create later
// import MySchedule from "./pages/MySchedule/MySchedule";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public */}

        <Route path="/" element={<Login />} />
        <Route
          path="/managers"
          element={
            <AuthGuard>
              <RoleGuard allow={["Admin"]}>
                <Managers />
              </RoleGuard>
            </AuthGuard>
          }
        />
        {/* --- manager/admin pages --- */}
        <Route path="/change-password" element={<ChangePassword />} />
        <Route
          path="/dashboard"
          element={
            <AuthGuard>
              <RoleGuard allow={MANAGER_ROLES}>
                <Dashboard />
              </RoleGuard>
            </AuthGuard>
          }
        />
        <Route
          path="/today"
          element={
            <RoleGuard allow={MANAGER_ROLES}>
              <Today />
            </RoleGuard>
          }
        />
        <Route
          path="/workers"
          element={
            <RoleGuard allow={MANAGER_ROLES}>
              <Workers />
            </RoleGuard>
          }
        />
        <Route
          path="/workers/:id"
          element={
            <RoleGuard allow={MANAGER_ROLES}>
              <WorkerProfile />
            </RoleGuard>
          }
        />
        <Route
          path="/workstations"
          element={
            <RoleGuard allow={MANAGER_ROLES}>
              <Workstations />
            </RoleGuard>
          }
        />
        <Route
          path="/daily-schedule"
          element={
            <AuthGuard>
              <RoleGuard allow={MANAGER_ROLES}>
                <DailySchedule />
              </RoleGuard>
            </AuthGuard>
          }
        />
        <Route
          path="/weekly-board"
          element={
            <AuthGuard>
              <RoleGuard allow={MANAGER_ROLES}>
                <WeeklyShiftBoard />
              </RoleGuard>
            </AuthGuard>
          }
        />
        <Route
          path="/requests"
          element={
            <AuthGuard>
              <RoleGuard allow={MANAGER_ROLES}>
                <Requests />
              </RoleGuard>
            </AuthGuard>
          }
        />
        {/* --- worker pages --- */}
        <Route
          path="/my-shifts"
          element={
            <RoleGuard allow={WORKER_ROLES}>
              <MyShifts />
            </RoleGuard>
          }
        />

        <Route
          path="/schedules"
          element={
            <AuthGuard>
              <Schedules />
            </AuthGuard>
          }
        />

        <Route
          path="/shift/:id"
          element={
            <AuthGuard>
              <ShiftDetails />
            </AuthGuard>
          }
        />

        {/* Worker pages later */}

        <Route
          path="/my-schedule"
          element={
            <AuthGuard>
              <MySchedule />
            </AuthGuard>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
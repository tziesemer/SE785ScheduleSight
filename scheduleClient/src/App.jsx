import { BrowserRouter, Routes, Route } from "react-router-dom";

import Login from "./pages/Login/Login";
import MyShifts from "./pages/MyShifts/MyShifts";
import Today from "./pages/Today/Today";
import Workers from "./pages/Workers/Workers";
import WorkerProfile from "./pages/Workers/WorkerProfile";
import Workstations from "./pages/Workstations/Workstations";
import RoleGuard from "./routes/RoleGuard";
import { MANAGER_ROLES, WORKER_ROLES } from "./utils/roles";

import AuthGuard from "./routes/AuthGuard";
import ShiftDetails from "./pages/ShiftDetails/ShiftDetails";
import Schedules from "./pages/Schedules/Schedules";
import ChangePassword from "./pages/ChangePassword/ChangePassword";
function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={<Login />}
        />

        {/* --- manager/admin pages --- */}
        <Route
          path="/today"
          element={<RoleGuard allow={MANAGER_ROLES}><Today /></RoleGuard>}
        />
        <Route
          path="/workers"
          element={<RoleGuard allow={MANAGER_ROLES}><Workers /></RoleGuard>}
        />
        <Route
          path="/workers/:id"
          element={<RoleGuard allow={MANAGER_ROLES}><WorkerProfile /></RoleGuard>}
        />
        <Route
          path="/workstations"
          element={<RoleGuard allow={MANAGER_ROLES}><Workstations /></RoleGuard>}
        />

        {/* --- worker pages --- */}
        <Route
          path="/my-shifts"
          element={<RoleGuard allow={WORKER_ROLES}><MyShifts /></RoleGuard>}
        />
        <Route
          path="/schedules"
          element={<AuthGuard><Schedules /></AuthGuard>}
        />
        <Route
          path="/shift/:id"
          element={
            <AuthGuard>
              <ShiftDetails />
            </AuthGuard>
          }
        />
        <Route
          path="/change-password"
          element={<ChangePassword />}
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
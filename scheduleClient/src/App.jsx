import { BrowserRouter, Routes, Route } from "react-router-dom";

import Login from "./pages/Login/Login";
import Today from "./pages/Today/Today";
import Workers from "./pages/Workers/Workers";
import WorkerProfile from "./pages/Workers/WorkerProfile";
import Workstations from "./pages/Workstations/Workstations";
import AuthGuard from "./routes/AuthGuard";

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

        <Route
          path="/today"
          element={<AuthGuard><Today /></AuthGuard>}
        />

        <Route
          path="/workers"
          element={<Workers />}
        />

        <Route
          path="/workers/:id"
          element={<WorkerProfile />}
        />

        <Route
          path="/workstations"
          element={<AuthGuard><Workstations /></AuthGuard>}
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
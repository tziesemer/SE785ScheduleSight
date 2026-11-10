import {
  BrowserRouter,
  Routes,
  Route,
} from "react-router-dom";

import Login from "./pages/Login/Login";
import Today from "./pages/Today/Today";
import Workers from "./pages/Workers/Workers";
import WorkerProfile from "./pages/Workers/WorkerProfile";
import Workstations from "./pages/Workstations/Workstations";
import ShiftDetails from "./pages/ShiftDetails/ShiftDetails";
import Schedules from "./pages/Schedules/Schedules";
import ChangePassword from "./pages/ChangePassword/ChangePassword";
import MySchedule from "./pages/MySchedule/MySchedule";
import AuthGuard from "./routes/AuthGuard";
import RoleGuard from "./routes/RoleGuard";

// create later
// import MySchedule from "./pages/MySchedule/MySchedule";

function App() {
  return (
    <BrowserRouter>

      <Routes>

        {/* Public */}

        <Route
          path="/"
          element={<Login />}
        />

        <Route
          path="/change-password"
          element={
            <ChangePassword />
          }
        />

        {/* Shared */}

        <Route
          path="/today"
          element={
            <AuthGuard>
              <Today />
            </AuthGuard>
          }
        />

        {/* Admin / Manager */}

        <Route
          path="/workers"
          element={
            <AuthGuard>
            
                <Workers />
           
            </AuthGuard>
          }
        />

        <Route
          path="/workers/:id"
          element={
            <AuthGuard>
           
                <WorkerProfile />
           
            </AuthGuard>
          }
        />

        <Route
          path="/workstations"
          element={
            <AuthGuard>
           
                <Workstations />
           
            </AuthGuard>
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
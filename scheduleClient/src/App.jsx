import { BrowserRouter, Routes, Route } from "react-router-dom";

import Login from "./pages/Login/Login";
import Today from "./pages/Today/Today";
import Workers from "./pages/Workers/Workers";
import WorkerProfile from "./pages/Workers/WorkerProfile";
import Workstations from "./pages/Workstations/Workstations";
import AuthGuard from "./routes/AuthGuard";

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
      </Routes>
    </BrowserRouter>
  );
}

export default App;
import { BrowserRouter, Routes, Route } from "react-router-dom";

import Login from "./pages/Login/Login";
import Today from "./pages/Today/Today";
import Workers from "./pages/Workers/Workers";
import WorkerProfile from "./pages/Workers/WorkerProfile";
import Workstations from "./pages/Workstations/Workstations";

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
          element={<Today />}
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
          element={<Workstations />}
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
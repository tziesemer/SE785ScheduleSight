import { BrowserRouter, Routes, Route } from "react-router-dom";

import Login from "./pages/Login/Login";
import Today from "./pages/Today/Today";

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
      </Routes>
    </BrowserRouter>
  );
}

export default App;
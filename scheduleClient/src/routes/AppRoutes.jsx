import { BrowserRouter, Routes, Route } from "react-router-dom";

function AppRoutes() {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<Login />} />
                <Route path="/my-shifts" element={<MyShifts />} />
                <Route path="/tradeboard" element={<Tradeboard />} />
                <Route path="/today" element={<DailySchedule />} />
                <Route path="/workers" element={<Workers />} />
                <Route path="/schedules" element={<Schedules />} />
                <Route path="/workstations" element={<Workstations />} />
            </Routes>
        </BrowserRouter>
    );
}

export default AppRoutes;
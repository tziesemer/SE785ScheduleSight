// Fake worker data so the Workers screens can be built before
// /api/workers routes exist. Shape matches the Worker
// profile model in server/src/models/Profiles.ts.
//
// `_id` stands in for the MongoDB id. Per the design doc,
// GET/PUT/DELETE /api/workers/:id use the *account* id 

export const mockWorkers = [
  {
    _id: "acc-001",
    userID: "WRK-101",
    name: "Jane Doe",
    email: "jane.doe@example.com",
    username: "janedoe",
    designation: "Full-time",
    weeklyMinHours: 32,
    weeklyMaxHours: 40,
    currentScheduledHours: 36,
    workedHours: 12,
    Proficiency: { id: "LVL-2", name: "Intermediate Assembly" },
    Accomodation: { id: "ACC-0", name: "None" },
  },
  {
    _id: "acc-002",
    userID: "WRK-102",
    name: "Marcus Lee",
    email: "marcus.lee@example.com",
    username: "mlee",
    designation: "Part-time",
    weeklyMinHours: 10,
    weeklyMaxHours: 24,
    currentScheduledHours: 28, // over max on purpose, for testing the flag
    workedHours: 8,
    Proficiency: { id: "LVL-1", name: "Basic Assembly" },
    Accomodation: { id: "ACC-2", name: "No heavy lifting" },
  },
  {
    _id: "acc-003",
    userID: "WRK-103",
    name: "Priya Shah",
    email: "priya.shah@example.com",
    username: "pshah",
    designation: "Volunteer",
    weeklyMinHours: 0,
    weeklyMaxHours: 8,
    currentScheduledHours: 4,
    workedHours: 0,
    Proficiency: { id: "LVL-1", name: "Basic Assembly" },
    Accomodation: { id: "ACC-0", name: "None" },
  },
  {
    _id: "acc-004",
    userID: "WRK-104",
    name: "Test Test",
    email: "test.test@example.com",
    username: "testt",
    designation: "Full-time",
    weeklyMinHours: 40,
    weeklyMaxHours: 40,
    currentScheduledHours: 35,
    workedHours: 14,
    Proficiency: { id: "LVL-1", name: "Basic Assembly" },
    Accomodation: { id: "ACC-0", name: "None" },
  },
];

// Dropdown choices for the Add/Edit worker form.
// Placeholder lists until the backend gives us real ones
// (ask Thomas whether these will come from an API endpoint).
export const PROFICIENCY_OPTIONS = [
  { id: "LVL-1", name: "Basic Assembly" },
  { id: "LVL-2", name: "Intermediate Assembly" },
  { id: "LVL-3", name: "Advanced Assembly" },
];

export const ACCOMMODATION_OPTIONS = [
  { id: "ACC-0", name: "None" },
  { id: "ACC-1", name: "Seated work only" },
  { id: "ACC-2", name: "No heavy lifting" },
];

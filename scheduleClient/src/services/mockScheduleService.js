let mockShifts = [
  {
    id: 1,
    workstation: "Front Desk",
    date: "2026-10-26",
    startTime: "09:00",
    endTime: "13:00",
    requiredWorkers: 2,
    status: "Draft",
  },
  {
    id: 2,
    workstation: "Loading Dock",
    date: "2026-10-26",
    startTime: "13:00",
    endTime: "17:00",
    requiredWorkers: 3,
    status: "Draft",
  },
];

export const getShifts = async () => {
  return Promise.resolve([...mockShifts]);
};

export const createShift = async (shift) => {
  mockShifts.push({
    ...shift,
    id: Date.now(),
    status: "Draft",
  });

  return Promise.resolve();
};

export const updateShift = async (id, updatedShift) => {
  mockShifts = mockShifts.map((shift) =>
    shift.id === id
      ? {
          ...shift,
          ...updatedShift,
        }
      : shift,
  );

  return Promise.resolve();
};

export const deleteShift = async (id) => {
  mockShifts = mockShifts.filter((shift) => shift.id !== id);

  return Promise.resolve();
};

export const publishSchedule = async () => {
  mockShifts = mockShifts.map((shift) => ({
    ...shift,
    status: "Published",
  }));

  return Promise.resolve();
};

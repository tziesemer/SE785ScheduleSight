# ScheduleSight

**Smart Workforce Scheduling & Operations Management Platform**  
*Pace University — SE 785 Software Engineering Studio (Fall 2026 — Group B)*

ScheduleSight is a decoupled, full-stack workforce scheduling and operations management web application built for organizations managing mixed teams of full-time staff, part-time employees, and volunteers. It combines a **Weekly Shift Board** (governing who works when) with a **Daily Workstation Schedule** (governing who covers which physical station), backed by real-time Socket.IO alerts, role-based access control, non-overridable workplace accommodation enforcement, and immutable compliance auditing.

---

## Team & Attribution (Group B)

- **Naushad Azim** (`na44357n@pace.edu`) — User Manual & Project Guide, Original UML/System Diagrams, Manual QA Test Cases Suite
- **Fnu Jyoti** (`fj47936n@pace.edu`) — Consolidated Master Software Requirements Document, Frontend UI Development, Final Presentation Deck
- **Zack Stith** (`zs19559n@pace.edu`) — Frontend UI Development, Initial SRD Draft, User Manual Visuals
- **Thomas Z McMahon** (`tz19453n@pace.edu`) — Backend Server & Database Architecture (100%), Backend Software Design Document (100%), Full-Stack Automated Vitest Suites (100%)
- **Faculty Advisor:** Prof. Sotirios Skevoulis

---

## Repository Structure

```text
SE785ScheduleSight/
├── documentation/           # Project deliverables (Master SRD, Server SDD, UML Diagrams, User Guide, QA Test Cases, Presentation)
├── scheduleClient/          # Active Frontend SPA (React 19, Vite 8, Material UI v9, Zustand)
├── server/                  # Backend REST & Socket.IO API (Node.js, Express 4, TypeScript, Mongoose 8)
├── client/                  # Legacy initial frontend scaffold (retained for posterity; inactive)
├── .github/                 # GitHub workflows and repository configuration
├── package.json             # Root workspace configuration
└── README.md                # Project documentation
```

---

## Core Features

- **Role-Based Access Control (Worker, Manager, Admin):** Server-side JWT authorization with tailored dashboards, route guards, and governance controls.
- **Worker & Qualification Management:** Track full-time, part-time, and volunteer designations, weekly min/max hours, proficiencies/certifications, and manager-restricted physical accommodation tags.
- **Post / Workstation Governance:** Configure priority-ordered workstations with operational category tags (e.g., `Standing`, `Heavy Lifting`, `Outdoor`) and automatic accommodation conflict blocking.
- **Weekly Shift Board & Daily Workstation Schedule:** Create shifts, assign workers to workstation windows, manage Draft vs. Published schedule visibility, monitor coverage gaps, and reconcile post-shift actual worked hours.
- **Two-Step Peer Shift Swaps & Time-Off Requests:** Workers propose shift trades (requiring peer acceptance before manager approval) or submit time-off requests, executed atomically via multi-document MongoDB ACID transactions.
- **Real-Time Notifications & Operations Analytics:** Instant in-app Socket.IO (`notification:new`) alerts, optional Resend email notifications, KPI summary cards, workforce/workstation utilization charts, and an immutable audit trail.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend (`scheduleClient/`)** | React 19, Vite 8, Material UI (MUI v9), React Router v7, Zustand, Axios, Recharts, Socket.IO Client |
| **Backend (`server/`)** | Node.js, Express 4, TypeScript (ES2022 / NodeNext), Mongoose 8, JWT, bcrypt, Socket.IO 4.8, Resend |
| **Database** | MongoDB (Atlas or local replica set for multi-document transactions) |
| **Testing** | Vitest 4.1, Supertest, `mongodb-memory-server` (`MongoMemoryReplSet`), Istanbul Coverage |

---

## Getting Started

### Prerequisites

- **Node.js** v18+ and **npm**
- **MongoDB** (MongoDB Atlas URI or local MongoDB instance)

### 1. Clone the Repository

```bash
git clone https://github.com/tzmcmahon/SE785ScheduleSight.git
cd SE785ScheduleSight
```

### 2. Install Dependencies

Install dependencies for both the backend server and the active frontend client (`scheduleClient`):

```bash
cd server
npm install

cd ../scheduleClient
npm install
```

*(Note: The `client/` folder is an early template artifact kept for posterity and does not need to be installed or run.)*

### 3. Configure Environment Variables

Create a `.env` file inside `server/` with your database and authentication settings:

```env
PORT=8080
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/schedulesight
JWT_SECRET=replace_with_a_strong_random_secret
CLIENT_URL=http://localhost:5173
# Optional email notifications via Resend:
RESEND_API_KEY=re_xxxxxxxxx
```

*(On initial startup, the server automatically seeds a default Admin account if none exists in the database.)*

### 4. Run the Application in Development

Start the backend API server (from `server/`):

```bash
cd server
npm run dev
```

In a second terminal, start the frontend Vite dev server (from `scheduleClient/`):

```bash
cd scheduleClient
npm run dev
```

The frontend runs at `http://localhost:5173` and communicates with the backend API on `http://localhost:8080`.

---

## Running Automated Tests

Both the backend and active frontend include automated **Vitest** unit and integration test suites:

```bash
# Run backend unit & integration tests with coverage
cd server
npm test

# Run frontend unit & component tests with coverage
cd ../scheduleClient
npm test
```

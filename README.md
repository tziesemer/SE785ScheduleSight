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
├── documentation/           # Project deliverables (Master SRD, Server SDD, User Guide, UML Diagrams, QA Test Cases, Presentation)
├── scheduleClient/          # Active Frontend SPA (React 19, Vite 8, Material UI v9, Zustand) & Vitest Unit/Component Tests
├── server/                  # Backend REST & Socket.IO API (Node.js, Express 4, TypeScript, Mongoose 8) & Vitest Test Suites
├── client/                  # Legacy initial frontend scaffold (retained for posterity; inactive)
├── .github/                 # GitHub workflows and repository configuration
├── package.json             # Root workspace configuration
└── README.md                # Project documentation

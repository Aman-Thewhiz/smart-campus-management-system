# Smart Campus Management System — Project Reference

> **Purpose:** This file is the single source of truth for the AI agent across all build phases.
> Read this at the start of every prompt session before writing any code.

---

## Project Identity

| Field | Value |
|---|---|
| Project Name | Smart Campus Management System (SCMS) |
| Stack | React · Node.js · Express · MySQL |
| UI Library | Chakra UI (primary) |
| Auth | JWT with role-based access control |
| State Management | React Context API + React Query |
| API Style | RESTful JSON API |

---

## UI Design Language

The dashboard aesthetic is inspired by the UpGradely reference image. Adhere to these principles throughout all frontend phases:

- **Layout:** Fixed left sidebar navigation (collapsed on mobile), top bar with search + user avatar + notifications, main content area with card-based panels
- **Color palette:** Soft gradient backgrounds (pastel pink → white → pastel green), white cards with subtle rounded corners and drop shadows, high-contrast dark pills for active nav items
- **Typography:** Clean sans-serif, large metric numbers for KPI cards, small muted labels beneath
- **Status indicators:** Colored pill badges — green = present/done, orange = in-progress, red = absent/overdue, dark = to-do
- **Spacing:** Generous padding inside cards, clear visual separation between sections
- **Calendar/grid elements:** Attendance shown as a weekly grid with circular check/cross icons
- **Tables:** Minimal row tables with avatar thumbnails for faculty/student names
- **Metric cards:** Icon in top-right corner (arrow/link), bold value, small trend description below

---

## Domain Model (from DBMS Report)

### Entities & Attributes

| Entity | Key Attributes |
|---|---|
| Department | department_id (PK), dept_name |
| Student | student_id (PK), name, email, phone, department_id (FK), password_hash |
| Faculty | faculty_id (PK), name, email, department_id (FK), password_hash |
| Admin | admin_id (PK), name, email, password_hash |
| Course | course_id (PK), course_name, department_id (FK), faculty_id (FK), credits, schedule_info |
| Enrollment | enrollment_id (PK), student_id (FK), course_id (FK), enrolled_at |
| Attendance | attendance_id (PK), student_id (FK), course_id (FK), date, status (present/absent/late) |
| Notice | notice_id (PK), title, body, created_by (FK → Admin), created_at, target_role |
| Result | result_id (PK), student_id (FK), course_id (FK), marks, grade, semester |
| Hostel | hostel_id (PK), student_id (FK), room_number, check_in_date |
| Library | borrow_id (PK), student_id (FK), book_title, borrow_date, return_date, status |
| Transport | route_id (PK), route_name, departure_time, stop_list |

### Relationships (cardinality)

- Department 1 → N Student
- Department 1 → N Faculty
- Department 1 → N Course
- Faculty 1 → N Course
- Student N ↔ N Course (via Enrollment)
- Student + Course + Date → Attendance (N records)
- Admin 1 → N Notice
- Student 1 → N Result
- Student 1 → 1 Hostel (optional)
- Student 1 → N Library borrow records

---

## User Roles & Permissions

| Role | Key Capabilities |
|---|---|
| **Student** | View own profile, enrolled courses, attendance %, results, timetable, notices, hostel & library info |
| **Faculty** | View assigned courses, mark attendance per session, enter/edit grades, view student lists per course |
| **Admin** | Full CRUD on departments, students, faculty, courses; assign faculty to courses; manage hostel, library, transport; broadcast notices; view system-wide analytics |

---

## API Namespace Convention

All endpoints are prefixed with `/api/v1/`.

| Resource | Base Path |
|---|---|
| Auth | `/api/v1/auth` |
| Students | `/api/v1/students` |
| Faculty | `/api/v1/faculty` |
| Departments | `/api/v1/departments` |
| Courses | `/api/v1/courses` |
| Enrollment | `/api/v1/enrollments` |
| Attendance | `/api/v1/attendance` |
| Results | `/api/v1/results` |
| Notices | `/api/v1/notices` |
| Facilities (Hostel/Library/Transport) | `/api/v1/facilities` |
| Analytics | `/api/v1/analytics` |

---

## Frontend Route Map

| Path | Component | Accessible By |
|---|---|---|
| `/login` | LoginPage | Public |
| `/dashboard` | Dashboard | All roles (content differs per role) |
| `/schedule` | SchedulePage | Student, Faculty |
| `/tasks` | TasksPage | Student |
| `/tests` | TestsPage | Student |
| `/reports` | ReportsPage | Student, Faculty, Admin |
| `/chat` | ChatPage | All roles |
| `/notes` | NotesPage | Student, Faculty |
| `/attendance` | AttendancePage | Student (view) / Faculty (mark) |
| `/courses` | CoursesPage | All roles |
| `/students` | StudentsPage | Admin, Faculty |
| `/faculty` | FacultyPage | Admin |
| `/departments` | DepartmentsPage | Admin |
| `/facilities` | FacilitiesPage | Admin, Student |
| `/notices` | NoticesPage | All roles |
| `/analytics` | AnalyticsPage | Admin |
| `/settings` | SettingsPage | All roles |
| `/profile` | ProfilePage | All roles |

---

## Normalization Rules Applied

The MySQL schema must conform to **BCNF**:

- 1NF: All columns hold atomic values; no repeating groups
- 2NF: No partial dependency on composite keys (enrollment, attendance use surrogate PKs)
- 3NF: Department details extracted to own table; referenced by FK
- BCNF: Every determinant is a candidate key; Course and Faculty are separate entities

---

## Phase Summary (Build Order)

| Phase | Title | Depends On |
|---|---|---|
| 1 | Project Bootstrap & Database Schema | — |
| 2 | Authentication & User Management API | Phase 1 |
| 3 | Academic Services API | Phase 2 |
| 4 | Facility & Communication Services API | Phase 3 |
| 5 | Frontend Bootstrap & Auth UI | Phase 1 |
| 6 | Shared Layout, Navigation & Dashboard Shell | Phase 5 |
| 7 | Student-Facing Frontend Features | Phase 6 |
| 8 | Faculty-Facing Frontend Features | Phase 6 |
| 9 | Admin Panel & Analytics Frontend | Phase 6 |
| 10 | Integration, Polish & Deployment Prep | All Phases |

---

## Conventions & Rules for the AI Agent

1. **Always read this file first** before starting or continuing any phase.
2. Never deviate from the MySQL relational schema defined above.
3. All backend routes must validate JWT and check the user's role before processing.
4. All Chakra UI components must follow the color/spacing design language described above.
5. React Query is used for all server-state (fetching, caching, mutations). Local UI state uses `useState`/`useContext` only.
6. Environment variables must be used for DB credentials, JWT secret, and API base URL. No hardcoded secrets.
7. Every API response follows the envelope format: `{ success: boolean, data: any, message: string }`.
8. Error responses include an HTTP status code and `{ success: false, message: "..." }`.
9. Passwords are hashed with bcrypt before storage. Never return password fields in API responses.
10. Dates stored as `DATE` or `DATETIME` in MySQL; sent as ISO 8601 strings over the API.

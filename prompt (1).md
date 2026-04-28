# Smart Campus Management System — Phased Build Prompts

> **How to use this file:**
> Each phase is a self-contained prompt block you paste to your AI coding agent.
> Always begin every session by telling the agent: *"Read reference.md before you start."*
> Phases must be executed in order. Never skip a phase.

---

## ──────────────────────────────────────────
## PHASE 1 — Project Bootstrap & MySQL Database Schema
## ──────────────────────────────────────────

```
Read reference.md completely before doing anything else.

You are setting up the foundational layer of the Smart Campus Management System (SCMS).
This is Phase 1 of 10. Nothing from a previous phase exists yet — you are starting fresh.

Your goals for this phase:

BACKEND BOOTSTRAP
- Initialize a Node.js + Express project with a clean, production-ready folder structure
  separating concerns: routes, controllers, models, middleware, config, and utilities.
- Set up environment variable support. Required variables are: DB_HOST, DB_PORT, DB_USER,
  DB_PASSWORD, DB_NAME, JWT_SECRET, JWT_EXPIRES_IN, PORT, CLIENT_ORIGIN.
- Configure a MySQL connection pool (not a single connection). The pool must be exported
  as a shared module for use across all controllers.
- Set up global Express middleware: CORS (restrict to CLIENT_ORIGIN), JSON body parser,
  a request logger, and a centralized error handler that catches unhandled errors and
  returns the standard envelope response defined in reference.md.
- Add a health-check route at GET /api/v1/health that returns server status and DB
  connectivity status.

DATABASE SCHEMA
- Write a single SQL migration file that creates ALL tables for the SCMS in the correct
  FK-dependency order. Base the schema exactly on the domain model in reference.md.
- Every table must have: a primary key, created_at and updated_at DATETIME columns with
  DEFAULT and ON UPDATE triggers, and all foreign keys must use ON DELETE RESTRICT unless
  logically justified otherwise.
- The Users concept is implemented as three separate role tables: students, faculty, admin.
  Each has its own password_hash column. Do not create a single shared users table.
- The Attendance table status column must use a MySQL ENUM('present','absent','late').
- The Notice table target_role must use ENUM('all','student','faculty').
- Include a seed SQL file with: 3 departments, 2 admins, 5 students (spread across
  departments), 3 faculty members, 6 courses, enrollments, sample attendance records for
  the current month, and 2 notices.

FRONTEND BOOTSTRAP
- Initialize a React project (Vite) configured for the src/ convention.
- Install and configure Chakra UI with a custom theme. The theme must define:
  a custom color palette matching the soft pastel gradient aesthetic from reference.md
  (pastel pink, pastel green, white, near-black for text, orange and green for status
  pills), custom border radius tokens (card radius should be 16px), and custom shadow
  tokens for cards.
- Set up React Router with a root layout that wraps all routes.
- Set up React Query with a QueryClient configured for sensible defaults (stale time,
  retry count).
- Set up an Axios instance that reads the API base URL from VITE_API_BASE_URL, attaches
  the JWT from localStorage on every request, and handles 401 responses by clearing
  auth state and redirecting to /login.
- Create placeholder page components for every route listed in reference.md so the router
  does not throw on navigation.
- The app must compile and run without errors at the end of this phase.

Confirm when Phase 1 is complete and list what was created.
```

---

## ──────────────────────────────────────────
## PHASE 2 — Authentication & User Management API
## ──────────────────────────────────────────

```
Read reference.md completely before doing anything else.

You are continuing the Smart Campus Management System (SCMS) build.
Phase 1 is complete: the Express server, MySQL connection pool, all database tables,
seed data, and the React + Chakra UI frontend skeleton all exist and are working.
This is Phase 2 of 10.

Your goals for this phase:

AUTHENTICATION API
- Build POST /api/v1/auth/login. It accepts { email, password, role } where role is
  one of "student", "faculty", or "admin". It looks up the user in the correct table
  for that role, verifies the bcrypt password, and returns a signed JWT containing
  { userId, role, name, email, departmentId (if applicable) }. On success return the
  token and a sanitized user object (no password_hash). On failure return 401.
- Build POST /api/v1/auth/logout as a server-side invalidation stub (return 200 success;
  the real invalidation is client-side token deletion, but the route must exist).
- Build GET /api/v1/auth/me. It is protected by the JWT middleware. It returns the
  currently authenticated user's profile from the correct role table.
- Build POST /api/v1/auth/change-password. Protected route. Accepts { currentPassword,
  newPassword }. Validates the current password, then updates the hash.

JWT MIDDLEWARE
- Create a reusable Express middleware called authenticateToken that validates the JWT
  from the Authorization Bearer header and attaches the decoded payload to req.user.
- Create a factory middleware called requireRole(...roles) that accepts one or more role
  strings and returns 403 if req.user.role is not in the allowed list.

STUDENT MANAGEMENT API (Admin only for write operations)
- GET /api/v1/students — Admin only. Returns paginated list of students with department
  name joined. Supports query params: page, limit, search (name/email), departmentId.
- GET /api/v1/students/:id — Admin or the student themselves. Returns full profile with
  department name, enrolled course count, and attendance summary percentage.
- POST /api/v1/students — Admin only. Creates a new student. Auto-generates a default
  password (student's roll number or a configurable default). Returns the new record.
- PUT /api/v1/students/:id — Admin only. Updates student profile fields. Cannot update
  password through this route.
- DELETE /api/v1/students/:id — Admin only. Soft-delete by setting an is_active flag.

FACULTY MANAGEMENT API (Admin only for write operations)
- Mirror the student management routes for faculty at /api/v1/faculty with appropriate
  field differences (faculty has no phone, no hostel, etc.).
- GET /api/v1/faculty/:id must additionally return the list of courses assigned to that
  faculty member.

DEPARTMENT API
- Full CRUD at /api/v1/departments — Admin only for POST/PUT/DELETE.
- GET /api/v1/departments (public/authenticated) returns all departments with student
  count and faculty count joined.

All routes in this phase must use the standard response envelope from reference.md.
All write routes must validate request bodies and return 422 with field-level error
details if validation fails.

Confirm when Phase 2 is complete and list all endpoints created with their HTTP methods.
```

---

## ──────────────────────────────────────────
## PHASE 3 — Academic Services API
## ──────────────────────────────────────────

```
Read reference.md completely before doing anything else.

You are continuing the Smart Campus Management System (SCMS) build.
Phase 1 and Phase 2 are complete. The database schema, seed data, auth system,
JWT middleware, and all user/department management routes are working.
This is Phase 3 of 10.

Your goals for this phase:

COURSE MANAGEMENT API
- GET /api/v1/courses — Authenticated. Returns all courses with department name and
  faculty name joined. Supports filters: departmentId, facultyId, search.
- GET /api/v1/courses/:id — Authenticated. Returns course detail plus the list of
  enrolled students (admin/faculty only) and session schedule information.
- POST /api/v1/courses — Admin only. Creates a course, assigns it to a department and
  a faculty member.
- PUT /api/v1/courses/:id — Admin only. Can reassign faculty or update schedule.
- DELETE /api/v1/courses/:id — Admin only. Only allowed if there are zero enrollments.

ENROLLMENT API
- GET /api/v1/enrollments — Returns enrollments. Students see only their own.
  Admin/Faculty see all, filterable by studentId or courseId.
- POST /api/v1/enrollments — Admin or Student. Enrolls a student in a course.
  Must reject if the student is already enrolled in that course.
- DELETE /api/v1/enrollments/:id — Admin only. Un-enrolls a student.
- GET /api/v1/enrollments/my-courses — Student only. Returns the authenticated student's
  enrolled courses with course detail, faculty name, and schedule.

ATTENDANCE API
- POST /api/v1/attendance/mark — Faculty only. Accepts { courseId, date, records[] }
  where records is an array of { studentId, status }. Performs an upsert so re-marking
  a session replaces the previous records for that course+date combination.
- GET /api/v1/attendance — Admin/Faculty. Filter by courseId, studentId, date range.
  Returns paginated results.
- GET /api/v1/attendance/my-summary — Student only. Returns per-course attendance
  summary: total sessions, sessions present, percentage, and the last 30-day daily
  breakdown (used for the calendar attendance grid in the UI).
- GET /api/v1/attendance/course-summary/:courseId — Faculty/Admin. Returns attendance
  rate per student for that course, sorted by percentage ascending.

RESULTS API
- GET /api/v1/results/my-results — Student only. Returns all results for the
  authenticated student grouped by semester.
- GET /api/v1/results/course/:courseId — Faculty/Admin. Returns all student results for
  a specific course.
- POST /api/v1/results — Faculty for their assigned courses, Admin for any. Creates or
  updates a result record for a student-course pair.
- GET /api/v1/results/gpa/:studentId — Admin or the student themselves. Computes and
  returns the cumulative GPA based on grade-to-point mapping stored in the DB.

TIMETABLE / SCHEDULE
- GET /api/v1/schedule/today — Student or Faculty. Returns today's classes for the
  authenticated user based on their enrollments (student) or assigned courses (faculty),
  including course name, room/location, and teacher name.
- GET /api/v1/schedule/week — Same as above but for the full current week.

All endpoints must use JWT authentication and the requireRole middleware from Phase 2.
All responses must use the standard envelope format.

Confirm when Phase 3 is complete and list all endpoints with HTTP methods.
```

---

## ──────────────────────────────────────────
## PHASE 4 — Facility & Communication Services API
## ──────────────────────────────────────────

```
Read reference.md completely before doing anything else.

You are continuing the Smart Campus Management System (SCMS) build.
Phases 1, 2, and 3 are complete. All academic service routes (courses, enrollments,
attendance, results, schedule) are working. This is Phase 4 of 10.

Your goals for this phase:

NOTICES API
- GET /api/v1/notices — Authenticated. Returns notices targeted to the user's role
  (i.e., notices with target_role = 'all' OR target_role = user's role), sorted newest
  first. Supports pagination.
- GET /api/v1/notices/:id — Authenticated. Returns a single notice.
- POST /api/v1/notices — Admin only. Creates a notice with title, body, and target_role.
- PUT /api/v1/notices/:id — Admin only.
- DELETE /api/v1/notices/:id — Admin only.

HOSTEL API
- GET /api/v1/facilities/hostel — Admin sees all allocations. Student sees their own.
- POST /api/v1/facilities/hostel — Admin only. Allocates a room to a student.
  Validate that the student is not already allocated.
- PUT /api/v1/facilities/hostel/:id — Admin only. Update room or check-in date.
- DELETE /api/v1/facilities/hostel/:id — Admin only. Deallocates.

LIBRARY API
- GET /api/v1/facilities/library — Admin sees all borrow records. Student sees their own.
  Supports filter by status (borrowed/returned/overdue).
- POST /api/v1/facilities/library — Admin only. Creates a borrow record for a student.
- PUT /api/v1/facilities/library/:id — Admin only. Mark book as returned (sets
  return_date, status = 'returned'). Auto-flag as overdue if return_date is past due.
- GET /api/v1/facilities/library/overdue — Admin only. Returns all overdue records.

TRANSPORT API
- GET /api/v1/facilities/transport — Authenticated. Returns all transport routes with
  departure times and stop list.
- POST /api/v1/facilities/transport — Admin only. Creates a route.
- PUT /api/v1/facilities/transport/:id — Admin only.
- DELETE /api/v1/facilities/transport/:id — Admin only.

ANALYTICS API (Admin only)
- GET /api/v1/analytics/overview — Returns: total students, total faculty, total courses,
  total departments, overall attendance rate (%), average GPA across all students,
  active notices count, current hostel occupancy count.
- GET /api/v1/analytics/attendance-trend — Returns attendance rate per day for the last
  30 days, suitable for rendering a line chart on the admin dashboard.
- GET /api/v1/analytics/department-stats — Returns per-department: student count,
  faculty count, course count, average attendance rate.
- GET /api/v1/analytics/top-performers — Returns top 5 students by GPA and top 5 courses
  by attendance rate.

At the end of this phase the entire backend API surface is complete.
Run a checklist confirming every endpoint from Phases 2, 3, and 4 returns valid JSON
responses when hit with sample data from the seed file.

Confirm when Phase 4 is complete and list all new endpoints with HTTP methods.
```

---

## ──────────────────────────────────────────
## PHASE 5 — Frontend: Auth UI & Protected Routing
## ──────────────────────────────────────────

```
Read reference.md completely before doing anything else.

You are continuing the Smart Campus Management System (SCMS) build.
The complete backend API (Phases 1–4) is working. The React + Chakra UI project
skeleton from Phase 1 exists with placeholder routes. This is Phase 5 of 10.

Your goals for this phase:

AUTH CONTEXT
- Create a global AuthContext and AuthProvider using React Context API.
  It must store: user object (id, name, email, role, departmentId), token, isLoading,
  and expose: login(email, password, role), logout(), isAuthenticated.
- On app mount, the provider must check for a stored token, call GET /api/v1/auth/me
  to rehydrate the user object, and set isLoading = false when done.
- login() must call POST /api/v1/auth/login, store the token, set the user, and return
  so the calling component can redirect.
- logout() clears the token, resets user to null, and navigates to /login.

PROTECTED ROUTE
- Create a ProtectedRoute component that reads from AuthContext. If the user is not
  authenticated, it redirects to /login. If the user's role is not in an optional
  allowedRoles prop, it redirects to /dashboard.
- Wrap all routes in reference.md's route map with ProtectedRoute, applying the correct
  allowedRoles for each route based on the Accessible By column.

LOGIN PAGE
- Build the full Login page at /login. It must not be accessible to logged-in users
  (redirect to /dashboard if already authenticated).
- The layout is a centered card on a soft gradient background matching the SCMS color
  palette from reference.md.
- The card contains: the SCMS logo/wordmark area, a role selector (three pill/tab buttons:
  Student · Faculty · Admin), email input, password input, a "Sign In" button.
- Show a loading spinner inside the button while the request is in flight.
- Show an inline error alert below the form if login fails.
- On success, navigate to /dashboard.

CHANGE PASSWORD PAGE (within Settings)
- Inside the SettingsPage placeholder, build a Change Password section. It contains
  fields for current password, new password, confirm new password. Calls
  POST /api/v1/auth/change-password. Show success/error toast notifications (Chakra
  useToast).

At the end of Phase 5, the login flow must work end-to-end: a seed user can log in,
the token is stored, /dashboard shows a placeholder, and refreshing the page keeps the
user logged in.

Confirm when Phase 5 is complete.
```

---

## ──────────────────────────────────────────
## PHASE 6 — Frontend: Shared Layout, Navigation & Dashboard Shell
## ──────────────────────────────────────────

```
Read reference.md completely before doing anything else.

You are continuing the Smart Campus Management System (SCMS) build.
Phase 5 is complete: auth context, protected routing, and the login page all work.
Users can log in and are kept authenticated on refresh. This is Phase 6 of 10.

Your goals for this phase:

MAIN APP LAYOUT
- Build the AppLayout component that wraps every authenticated route. It renders:
  a fixed-width left sidebar, a top bar, and a scrollable main content area.
- The sidebar must exactly mirror the UpGradely UI reference: white background, app
  name/logo at the top, navigation items as icon+label rows, the active item highlighted
  with a dark filled pill, Settings at the bottom. Use Chakra UI icons or react-icons.
- Navigation items to render (conditionally by role — see reference.md route map):
  Dashboard, Schedule, Tasks (student), Tests (student), Reports, Chat, Notes, Settings.
  Admin-only additions: Students, Faculty, Departments, Facilities, Analytics.
- The top bar contains: a search input (cosmetic in this phase), a greeting with the
  logged-in user's name and role badge, a notification bell icon (with badge count
  placeholder), and a user avatar (first letter of name as fallback).
- The layout must be fully responsive: on mobile the sidebar collapses into a hamburger
  drawer.

DASHBOARD PAGE — ROLE-AWARE SHELL
- Build the DashboardPage that renders different content based on the user's role from
  AuthContext. Structure each role's dashboard using the card layout from reference.md.

- STUDENT DASHBOARD: Render the following cards (data fetched from real APIs):
    - GPA card: display current GPA value with a High/Med/Low badge based on threshold,
      trend text below ("X% higher than last semester").
    - On-time rate card: display attendance percentage with same badge logic.
    - My Tasks card: tabbed panel (All · To Do · In Progress · Done) showing task items
      with status pills and subject/date labels. Use mock data in this phase; the real
      tasks feature is Phase 7.
    - Class Attendance card: a monthly calendar grid (Mon–Sun columns, week rows) where
      each day cell is a green circle with a checkmark (present), a red circle with X
      (absent), or a grey X (no class/weekend). Fetch data from
      GET /api/v1/attendance/my-summary.
    - My Schedule card: today's timetable as a compact table (Time · Lesson · Teacher
      avatar+name · Location). Fetch from GET /api/v1/schedule/today.

- FACULTY DASHBOARD: Render:
    - Total assigned courses count card.
    - Today's teaching schedule card (same table style as student).
    - A quick-link card to mark attendance for today's sessions.
    - Latest notices card showing 3 most recent notices.

- ADMIN DASHBOARD: Render:
    - Four KPI cards from GET /api/v1/analytics/overview: total students, total faculty,
      total courses, overall attendance rate.
    - Department stats table: GET /api/v1/analytics/department-stats.
    - Latest 3 notices with a "Post Notice" button.

Use React Query (useQuery) for all data fetching in this phase. Show Chakra Skeleton
loaders while data is loading. Show Chakra Alert on error.

Confirm when Phase 6 is complete and describe the rendered layout.
```

---

## ──────────────────────────────────────────
## PHASE 7 — Frontend: Student-Facing Features
## ──────────────────────────────────────────

```
Read reference.md completely before doing anything else.

You are continuing the Smart Campus Management System (SCMS) build.
Phases 1–6 are complete. The full backend is working, the shared layout renders,
and the role-aware dashboard shells are in place with live data. This is Phase 7 of 10.

Your goals for this phase — all components are Student role only:

SCHEDULE PAGE (/schedule)
- Full weekly timetable view. Fetch from GET /api/v1/schedule/week.
- Render as a visual day-column grid (Mon–Fri across the top, time slots as rows).
  Each class appears as a colored block in its time slot showing course name, teacher, room.
- Include a "Today" button to jump to the current day column.

MY COURSES PAGE (part of /courses for students)
- Fetch from GET /api/v1/enrollments/my-courses.
- Render a card grid. Each card: course name, faculty name + avatar, department badge,
  credit count, an attendance percentage badge for that course, and a link to the
  attendance detail for that course.

ATTENDANCE DETAIL PAGE
- Navigate from a course card. Fetch attendance for that specific course from
  GET /api/v1/attendance/my-summary filtered by courseId.
- Show the same calendar grid as the dashboard but full-page, plus a summary bar
  (sessions present / total sessions / percentage) and a status breakdown donut chart
  using recharts or Chakra's progress components.

RESULTS PAGE (/reports for students)
- Fetch from GET /api/v1/results/my-results.
- Render results grouped by semester. Each semester section shows a table of
  course name · marks · grade · credit hours.
- Show a cumulative GPA card at the top fetched from GET /api/v1/results/gpa/:studentId.

NOTICES PAGE (student view)
- Fetch from GET /api/v1/notices.
- Render as a list of cards: title, date badge, target role pill, body text truncated to
  2 lines with a "Read more" expand. Sort newest first.

FACILITIES PAGE (student view — /facilities)
- Hostel section: show the student's own hostel allocation (room number, building,
  check-in date) or a "Not allocated" state.
- Library section: show the student's borrow history in a table (book title, borrow date,
  due date, status pill). Highlight overdue rows in red.
- Transport section: list all routes in an accordion (route name → stop list on expand).

PROFILE PAGE (/profile)
- Show the student's own profile: avatar (initials), name, email, phone, department,
  student ID. Non-editable in this phase except for the avatar (just color/initial style).

For every page in this phase, use React Query for fetching, Chakra Skeleton for loading
states, and Chakra Alert for errors. All pages must render correctly within the AppLayout
from Phase 6.

Confirm when Phase 7 is complete.
```

---

## ──────────────────────────────────────────
## PHASE 8 — Frontend: Faculty-Facing Features
## ──────────────────────────────────────────

```
Read reference.md completely before doing anything else.

You are continuing the Smart Campus Management System (SCMS) build.
Phases 1–7 are complete. All student-facing pages are built and working.
This is Phase 8 of 10.

Your goals for this phase — all components are Faculty role only:

MY COURSES PAGE (faculty view of /courses)
- Fetch the faculty member's assigned courses from GET /api/v1/courses?facultyId=me.
- Render as a card grid: course name, department badge, enrolled student count,
  average attendance rate for the course, and action buttons (View Students, Mark
  Attendance).

STUDENT ROSTER PAGE
- Accessible from each course card. Show the list of enrolled students for that course.
  Fetch from GET /api/v1/courses/:id with the enrolled student list.
- Each row: student name, email, department, attendance percentage for this course,
  latest grade.

MARK ATTENDANCE PAGE
- Accessible from the course card or dashboard quick-link.
- The faculty selects a date (defaults to today) and sees a list of all enrolled students.
- Each student row has a three-way toggle: Present · Late · Absent (styled as colored
  pill toggles matching the status color palette).
- A "Submit Attendance" button calls POST /api/v1/attendance/mark with the entire session.
- After submission, show a success toast and redirect back to the course.
- If attendance for that date already exists, pre-populate the toggles with existing values
  so the faculty can correct them.

ENTER GRADES PAGE
- Accessible from the student roster. Faculty selects a student within their course.
- Form: marks input (number), grade selector (letter grade A–F or computed from marks),
  semester input. Submits to POST /api/v1/results.
- Show existing result if one already exists for that student-course pair (update flow).

ATTENDANCE SUMMARY PAGE (faculty view)
- Fetch from GET /api/v1/attendance/course-summary/:courseId.
- Render a sortable table: student name, total sessions, present, absent, late, percentage.
  Rows with percentage below 75% are highlighted in a warning color.
- Include a CSV export button that downloads the table data.

NOTICES PAGE (faculty view)
- Same read-only notices list as the student view fetched from GET /api/v1/notices.

For every page, use React Query, Chakra Skeleton, and Chakra Alert. All pages render
inside AppLayout from Phase 6. Faculty users must not be able to access student-only
routes and vice versa (ProtectedRoute from Phase 5 enforces this).

Confirm when Phase 8 is complete.
```

---

## ──────────────────────────────────────────
## PHASE 9 — Frontend: Admin Panel & Analytics
## ──────────────────────────────────────────

```
Read reference.md completely before doing anything else.

You are continuing the Smart Campus Management System (SCMS) build.
Phases 1–8 are complete. Student and faculty frontend features are fully built.
This is Phase 9 of 10.

Your goals for this phase — all components are Admin role only unless noted:

STUDENTS MANAGEMENT PAGE (/students)
- A full data table of all students. Fetch paginated from GET /api/v1/students with
  support for search by name/email and filter by department.
- Each row: student ID, name, email, department badge, enrolled courses count, attendance
  percentage, status badge (active/inactive). Row actions: Edit, Deactivate.
- A prominent "Add Student" button opens a Chakra Modal with a form for all student
  fields. Submits to POST /api/v1/students. On success, invalidate the React Query cache
  to refresh the table.
- Inline row edit: clicking Edit opens the same modal pre-filled with that student's data.
  Submits to PUT /api/v1/students/:id.

FACULTY MANAGEMENT PAGE (/faculty)
- Mirror the student management page for faculty. Includes the assigned courses count in
  each row. Add/Edit modal fields match the Faculty entity from reference.md.

DEPARTMENTS PAGE (/departments)
- Card grid of all departments. Each card: department name, student count, faculty count,
  course count. Cards have Edit and Delete icon buttons.
- "Add Department" button opens a modal. Delete is disabled if the department has students
  or faculty (show a tooltip explaining why).

COURSES MANAGEMENT PAGE (/courses — admin view)
- Table of all courses. Columns: course name, department, assigned faculty, enrolled
  students count, credits. Row actions: Edit, Delete.
- Add/Edit modal: course name, department selector (dropdown), faculty selector (dropdown,
  filtered by selected department), credits, schedule info text.
- Delete is blocked if there are active enrollments.

NOTICES MANAGEMENT PAGE (/notices — admin)
- Split view: left column is the notices list (same card style as student/faculty view);
  right column is a compose panel with title input, target role selector (All / Student /
  Faculty), and a rich text area for body. Post via POST /api/v1/notices.
- Existing notices show Edit and Delete icon buttons.

FACILITIES MANAGEMENT PAGE (/facilities — admin)
- Three tabs: Hostel · Library · Transport.
  - Hostel tab: table of all allocations with a "Allocate Room" button.
  - Library tab: table of borrow records filterable by status; buttons to add a borrow
    record and to mark returns. Overdue rows highlighted.
  - Transport tab: list of routes in a table with Add/Edit/Delete.

ANALYTICS PAGE (/analytics — admin)
- Top row: four KPI stat cards (total students, faculty, attendance rate, avg GPA) from
  GET /api/v1/analytics/overview.
- Attendance Trend chart: a line chart (use recharts) of daily attendance rate over the
  last 30 days. Fetch from GET /api/v1/analytics/attendance-trend.
- Department Stats: a bar chart (recharts) comparing departments by student count and
  average attendance. Fetch from GET /api/v1/analytics/department-stats.
- Top Performers table: top 5 students by GPA. Fetch from
  GET /api/v1/analytics/top-performers.
- All charts must use the SCMS color palette tokens from the Chakra theme.

For every page, use React Query mutations for all write operations with optimistic
updates where appropriate. Show React Query loading/error states with Chakra components.

Confirm when Phase 9 is complete.
```

---

## ──────────────────────────────────────────
## PHASE 10 — Integration, Polish & Deployment Prep
## ──────────────────────────────────────────

```
Read reference.md completely before doing anything else.

You are in the final phase of the Smart Campus Management System (SCMS) build.
Phases 1–9 are complete. The entire backend API and all three role-specific frontend
experiences (student, faculty, admin) are built. This is Phase 10 of 10.

Your goals for this phase:

CROSS-CUTTING INTEGRATION CHECKS
- Verify that every frontend page is connected to its real API endpoint (no mock data
  remaining except for the Tasks/Chat features which are explicitly noted as stubs).
- Confirm that role-based access is enforced: log in as each of the three seed roles
  and verify that disallowed routes redirect correctly and that the sidebar nav only
  shows items relevant to the active role.
- Confirm the JWT expiry is handled: simulate an expired token scenario and verify the
  app redirects to /login gracefully without a crash.

UI POLISH
- Audit every page against the design language in reference.md. Ensure consistent:
  card border-radius, shadow style, spacing, color usage for status pills.
- Add page-level skeleton loaders for the initial data fetch on every page that doesn't
  already have one.
- Add empty state illustrations/messages for tables and lists when there is no data
  (e.g., "No courses enrolled yet", "No attendance records").
- The AppLayout sidebar active state must update correctly when navigating between pages.
- All Chakra toast notifications must use consistent positioning (bottom-right) and
  duration (3000ms success, 5000ms error).
- Ensure the login page gradient background and card design are pixel-accurate to the
  reference aesthetic.

FORMS & VALIDATION
- All admin forms (add student, add course, mark attendance, etc.) must have client-side
  validation with inline error messages before the API call is made.
- Confirm that server-side 422 validation errors are surfaced per-field in the form UI,
  not just as a generic toast.

PERFORMANCE & CLEANUP
- Ensure React Query cache keys are consistent and meaningful across the app.
- Ensure no console errors or warnings on any page.
- Remove all unused imports and placeholder comments.
- Confirm the Axios instance correctly attaches the refreshed token on every request
  after a logout/re-login cycle without a page refresh.

ENVIRONMENT & DEPLOYMENT PREP
- Create a .env.example file for both the backend and frontend listing every required
  environment variable with placeholder values and a comment explaining each.
- Create a README.md at the project root with: project overview, tech stack, prerequisites,
  setup instructions (backend then frontend), how to run the seed, and how to access
  the app with the three seed credentials (role, email, password).
- Ensure the backend serves the built React dist folder in production mode when
  NODE_ENV=production so the entire app can be served from a single Node.js process.

FINAL CHECKLIST
Before confirming Phase 10 complete, verify each item:
  [ ] All 3 role logins work end-to-end
  [ ] Dashboard KPI cards show real data
  [ ] Attendance marking flow works (faculty → student sees update)
  [ ] Admin can add a student and that student can log in
  [ ] Analytics charts render with seed data
  [ ] No hardcoded credentials or secrets in source files
  [ ] .env.example files exist for both backend and frontend
  [ ] README.md exists with setup instructions

Confirm when Phase 10 is complete. The project is ready for submission.
```

---

## Agent Instructions Summary

> Paste this block as a system prompt if your AI coding agent supports system prompts:

```
You are building the Smart Campus Management System (SCMS), a full-stack web application
using React (Vite), Chakra UI, Node.js, Express, and MySQL.

Rules you must always follow:
1. Read reference.md at the start of every session.
2. Never deviate from the domain model, API conventions, or UI design language in reference.md.
3. Execute one phase at a time. Never jump ahead.
4. Every phase builds on the previous. Assume prior phases are complete and working.
5. Always use the standard API response envelope: { success, data, message }.
6. Never hardcode secrets. Use environment variables.
7. Use React Query for all server state. Never fetch in useEffect directly.
8. Confirm completion with a summary at the end of each phase.
```

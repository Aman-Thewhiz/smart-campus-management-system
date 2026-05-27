# Smart Campus Management System Frontend

React/Vite frontend for SCMS with Chakra UI, Redux Toolkit auth/UI state, redux-persist for auth session persistence, and React Query for all API-owned data.

## Available Scripts

```bash
npm run dev
npm run build
npm run lint
npm run preview
```

## Environment

Copy `.env.example` to `.env` and set:

- `VITE_API_BASE_URL`: Backend API namespace, including `/api/v1`
- `VITE_PROXY_TARGET`: Optional dev proxy target when using relative API URLs

## Role Coverage

- Student: dashboard, schedule, tasks, tests, courses, attendance, reports, notes, notices, facilities, profile
- Faculty: dashboard, schedule, courses, student roster, attendance marking, grade entry, notes, notices, profile
- Admin: dashboard, departments, students, faculty, courses, facilities, notices, analytics, profile

## Build Notes

The backend serves `frontend/dist` in production when `NODE_ENV=production`. Build this package before starting the production backend process.

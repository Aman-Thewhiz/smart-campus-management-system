# Smart Campus Management System (SCMS)

A full-stack campus ERP-style platform with role-based experiences for students, faculty, and administrators.

## Tech Stack
- Frontend: React (Vite), Chakra UI, React Query, React Router
- Backend: Node.js, Express, JWT auth
- Database: MySQL

## Monorepo Layout
- backend: Express API, MySQL integration, SQL migrations and seed data
- frontend: React application

## Prerequisites
- Node.js 18+
- npm 9+
- MySQL 8+
- mysql CLI (recommended for migration and seed commands)

## Environment Setup
1. Backend env file
   - Copy backend/.env.example to backend/.env
   - Fill DB credentials and JWT values

2. Frontend env file
   - Copy frontend/.env.example to frontend/.env
   - Set VITE_API_BASE_URL (include /api/v1)

## Database Setup
1. Create database:

```sql
CREATE DATABASE smart_campus;
```

2. Run schema migration from project root:

```bash
mysql -u root -p smart_campus < backend/sql/migrations/001_create_scms_schema.sql
```

3. Seed sample data:

```bash
mysql -u root -p smart_campus < backend/sql/seeds/001_seed_scms_data.sql
```

## Install Dependencies
From project root:

```bash
cd backend && npm install
cd ../frontend && npm install
```

## Run in Development
1. Start backend:

```bash
cd backend
npm run dev
```

2. Start frontend (separate terminal):

```bash
cd frontend
npm run dev
```

3. Open app:
- Frontend: http://localhost:5173
- API base (example): http://localhost:4000/api/v1

## Seed Login Credentials
These credentials correspond to the seeded role tables.

- Admin
  - Email: aditi.admin@scms.edu
  - Password: Admin@123

- Faculty
  - Email: neha.iyer@scms.edu
  - Password: Faculty@123

- Student
  - Email: aarav.mehta@scms.edu
  - Password: Student@123

## Production Build and Serve (Single Node Process)
The backend is configured to serve the built frontend when NODE_ENV=production.

1. Build frontend:

```bash
cd frontend
npm run build
```

2. Set backend production env in backend/.env:
- NODE_ENV=production
- PORT=<your_port>
- CLIENT_ORIGIN=<your_public_origin>
- Other required DB/JWT vars

3. Start backend:

```bash
cd backend
npm run start
```

4. Access app via backend host/port. Static frontend files are served from frontend/dist.

## Notes
- API responses follow the envelope format:
  - success (boolean)
  - data (any)
  - message (string)
- Authentication is JWT-based with role-based route checks.

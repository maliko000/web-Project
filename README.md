# CityPulse

CityPulse is a smart-city civic engagement platform that lets citizens report
local infrastructure and civic issues (potholes, streetlight failures, waste,
water leaks, and more). Reports are geo-located on an interactive map, tracked
through a full status lifecycle, and managed by administrators through a
role-based dashboard with analytics.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Database Setup](#database-setup)
- [Environment Variables](#environment-variables)
- [Running the Application](#running-the-application)
- [Available Scripts](#available-scripts)
- [API Overview](#api-overview)

---

## Features

**For citizens**

- Sign up / log in with JWT-based authentication (Argon2 password hashing).
- Submit civic reports with a title, description, category, priority, and
  location, optionally with geocoordinates and up to 5 images.
- View all reports on an interactive Leaflet map and as a 3D city view.
- Track each report's status history (`Pending → Approved → In Progress →
  Completed / Rejected`) and read comments.
- Receive in-app notifications and configure notification preferences.
- Edit profile and change password.

**For administrators**

- Role-based access control (`citizen`, `admin`, `super_admin`).
- Review, update, and delete reports; change report status with remarks.
- Manage users: view users and their reports, change roles, activate or
  deactivate accounts.
- Analytics dashboard with aggregated reporting metrics.

---

## Tech Stack

**Frontend**

| Technology | Purpose |
|---|---|
| React 19 | UI library |
| Vite 8 | Build tool & dev server |
| React Leaflet / Leaflet | 2D interactive maps |
| React Three Fiber / drei / three | 3D city visualization |
| lucide-react | Icon set |
| ESLint | Linting |

**Backend**

| Technology | Purpose |
|---|---|
| FastAPI | REST API framework |
| Uvicorn | ASGI server |
| psycopg 3 | PostgreSQL driver |
| PyJWT | JWT authentication |
| pwdlib (Argon2) | Password hashing |
| python-dotenv | Environment configuration |
| python-multipart | File uploads |

**Database**

- PostgreSQL (database name: `citypulse`)

---

## Project Structure

```
CityPulse/
├── backend/
│   ├── main.py               # FastAPI application (routes, auth, DB access)
│   ├── requirements.txt      # Python dependencies
│   ├── .env.example          # Template for backend environment variables
│   ├── migration_001.sql     # Idempotent schema migration
│   └── uploads/              # Uploaded report images (runtime data)
├── public/                   # Static assets served by Vite
├── src/                      # React frontend source
│   ├── main.jsx              # Frontend entry point
│   ├── App.jsx               # Root application component / routing
│   ├── components/           # Reusable UI components (map, 3D, badges, etc.)
│   ├── pages/                # Page-level components
│   ├── maps/                 # Map view components
│   └── utils/api.js          # Shared API client & helpers
├── index.html                # Vite HTML entry point
├── .env.example              # Template for frontend environment variables
├── package.json              # Frontend dependencies & scripts
└── vite.config.js            # Vite configuration
```

---

## Prerequisites

- **Node.js** 20+ and npm (developed with Node 26 / npm 11)
- **Python** 3.11+ (developed with Python 3.15)
- **PostgreSQL** 14+ running locally

---

## Installation

### 1. Clone and install frontend dependencies

```bash
npm install
```

### 2. Create a Python virtual environment and install backend dependencies

```bash
cd backend
python -m venv venv
# Windows (PowerShell)
.\venv\Scripts\Activate.ps1
# macOS / Linux
# source venv/bin/activate

pip install -r requirements.txt
```

---

## Database Setup

1. Make sure PostgreSQL is running and create the database:

   ```sql
   CREATE DATABASE citypulse;
   ```

2. Create the required tables (`users`, `reports`, `report_images`,
   `categories`, `notifications`, `notification_preferences`,
   `report_status_history`, `comments`). Populate `categories` with at least
   one row if the reports feature is used.

3. Apply the schema migration (idempotent and safe to re-run):

   ```bash
   # From the backend/ directory
   psql -U postgres -d citypulse -f migration_001.sql
   ```

   The migration only **adds** missing columns/tables and creates indexes using
   `IF NOT EXISTS` guards, so it never drops or overwrites existing data.

---

## Environment Variables

### Backend (`backend/.env`)

Copy the template and fill in your values:

```bash
cd backend
cp .env.example .env
```

| Variable | Description | Default |
|---|---|---|
| `DB_HOST` | PostgreSQL host | `127.0.0.1` |
| `DB_PORT` | PostgreSQL port | `5432` |
| `DB_NAME` | Database name | `citypulse` |
| `DB_USER` | Database user | `postgres` |
| `DB_PASSWORD` | Database password | _(empty)_ |
| `JWT_SECRET_KEY` | **Required.** Secret used to sign JWTs | — |
| `JWT_ALGORITHM` | JWT signing algorithm | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token lifetime in minutes | `30` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:5173,http://127.0.0.1:5173` |

> The real `.env` is git-ignored. Never commit secrets.

### Frontend (`.env` / `.env.local`)

Copy the template in the project root:

```bash
cp .env.example .env.local
```

| Variable | Description | Default |
|---|---|---|
| `VITE_API_URL` | Base URL of the backend API | `http://127.0.0.1:8000` |

---

## Running the Application

Run the backend and frontend in **two separate terminals**.

### Backend (from the `backend/` directory)

```bash
# Activate the virtual environment first, then:
uvicorn main:app --reload
```

The API will be available at `http://127.0.0.1:8000`.
Interactive docs: `http://127.0.0.1:8000/docs`.

### Frontend (from the project root)

```bash
npm run dev
```

The app will be available at `http://localhost:5173`.

---

## Available Scripts

Run from the project root:

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint |

---

## API Overview

All endpoints are served by the FastAPI backend (default `http://127.0.0.1:8000`).

**Health & meta**

- `GET /` — service info
- `GET /health` — health check
- `GET /db-check` — database connectivity check
- `GET /categories` — list report categories

**Authentication & profile**

- `POST /signup` — register a new user
- `POST /login` — obtain a JWT access token
- `GET /me` — current user profile
- `PUT /me` — update profile
- `PUT /change-password` — change password

**Reports**

- `GET /reports` — list reports
- `POST /reports` — create a report
- `PUT /reports/{report_id}` — update a report
- `DELETE /reports/{report_id}` — delete a report
- `PUT /reports/{report_id}/status` — change report status
- `POST /reports/{report_id}/images` — upload report images
- `GET /report-images/{filename}` — retrieve a report image
- `GET /reports/{report_id}/history` — status history for a report
- `GET /status-history` — status history feed
- `GET /reports/{report_id}/comments` — list comments
- `POST /reports/{report_id}/comments` — add a comment

**Notifications**

- `GET /notifications` — list notifications
- `PUT /notifications/{notification_id}/read` — mark one as read
- `PUT /notifications/read-all` — mark all as read
- `GET /notification-preferences` — get preferences
- `PUT /notification-preferences` — update preferences

**Admin**

- `GET /admin/users` — list users
- `GET /admin/users/{user_id}/reports` — reports for a user
- `PUT /admin/users/{user_id}/role` — update a user's role
- `PUT /admin/users/{user_id}/status` — activate / deactivate a user
- `GET /admin/analytics` — reporting analytics

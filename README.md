# SOLARGRID — P2P Neighborhood Solar Microgrid Management System

> **Powering Communities Through Shared Solar Energy**

SOLARGRID is a full-stack relational database and web application designed to manage rooftop solar energy generation, household electricity consumption, peer-to-peer (P2P) energy trading contracts, and monthly settlement reconciliation within a neighborhood microgrid.

Built as an academic Database Management Systems (DBMS) and full-stack software engineering project, SOLARGRID uses **MySQL (`solar_microgrid_db`)** as the single source of truth—preserving core relational tables, CHECK constraints, foreign keys, and database triggers alongside a secure **Express.js** REST API and a **React + Vite + Tailwind CSS** frontend.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [Repository Structure](#repository-structure)
- [Database Architecture & Business Rules](#database-architecture--business-rules)
- [Prerequisites](#prerequisites)
- [Setup & Installation](#setup--installation)
- [Running the Application](#running-the-application)
- [Testing & Verification](#testing--verification)
- [REST API Overview](#rest-api-overview)
- [Security Model](#security-model)
- [License](#license)

---

## Project Overview

In a neighborhood solar microgrid:
- **Prosumers (`PROSUMER`)** generate rooftop solar electricity and can sell surplus units (`kWh`) to neighbors.
- **Consumers (`CONSUMER`)** purchase available clean energy to cover electricity deficits.
- **Hybrid Households (`BOTH`)** can generate, consume, buy, and sell electricity.

SOLARGRID centralizes household registration, one-to-one smart meter assignment, generation/consumption logging, period-matched energy balance calculations, P2P contract lifecycle management, and monthly unit settlement tracking.

> **Scope Note:** All telemetry, energy balance, trading, and settlement records operate on persisted records in `solar_microgrid_db`. The application does not connect to live IoT meter hardware or external real-money payment gateways.

---

## Key Features

### Role-Based Portals
- **Grid Administrator (`ADMIN`)**:
  - Neighborhood-wide KPIs (households, meter health, total generation, total consumption, period-matched surplus/deficit, active contracts, settlement totals).
  - Full CRUD for **Households** and 1:1 **Smart Meters** (`ACTIVE`, `INACTIVE`, `MAINTENANCE`).
  - User provisioning and status management (`ACTIVE` / `INACTIVE`) for `PROSUMER` and `CONSUMER` accounts.
  - Full P2P contract management and transactional **Monthly Settlement** recording/reconciliation.
- **Prosumer (`PROSUMER`)**:
  - Household-scoped generation, consumption, and period-matched surplus dashboards.
  - Generation and consumption logging for their assigned smart meter.
  - P2P marketplace access to sell surplus energy (or buy from neighbors) within `CHECK_SELLER` eligibility rules.
  - Access to contracts and settlements involving their household.
- **Consumer (`CONSUMER`)**:
  - Household-scoped electricity consumption trends and period deficit monitoring.
  - Discovery of eligible solar sellers (`PROSUMER` or `BOTH` households with `ACTIVE` meters).
  - Purchase contract creation, cancellation of active contracts, and settlement tracking.

### Core Analytical & Operational Modules
- **Energy Monitoring**: Separate Generation and Consumption ledgers, date/household filtering, combined charts, and period-matched balance calculations (`Surplus = Generation - Consumption` within the matching reporting period).
- **P2P Marketplace**: Eligible seller directory, contract creation with real-time value estimates, contract detail modals with linked settlements, and database-enforced seller/self-trade validation.
- **Monthly Settlements**: Filterable settlement ledger enforcing `Cumulative UnitsTransferred <= UnitsAgreed` using MySQL transactions and `FOR UPDATE` row locking.
- **Analytics & Reports**: Interactive date-range, calendar-month, and household-level Recharts visualizations and monthly SQL breakdown tables.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite, Tailwind CSS, React Router DOM, Axios, Recharts, Lucide React |
| **Backend** | Node.js (ES Modules), Express.js, MySQL2 (connection pooling), JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, `dotenv` |
| **Database** | MySQL 8 (`solar_microgrid_db`), MySQL Workbench |

---

## Repository Structure

```text
D:\Solargrid\
├── Assertion and Trigger.sql   # Original CHECK constraint (CHK_DIFFERENT_HOUSES) & CHECK_SELLER trigger
├── Dispaly.sql                 # Core SELECT inspection queries
├── Insert.sql                  # Initial neighborhood sample data script
├── Query.sql                   # Core 6-table DDL definitions
├── check.sql                   # Trigger inspection helper (SHOW CREATE TRIGGER CHECK_SELLER)
├── dbcreate.sql                # Unrelated legacy scratch script (DO NOT EXECUTE)
├── LICENSE                     # MIT License
├── README.md
├── backend/
│   ├── config/db.js            # MySQL2 pool & transaction helper
│   ├── controllers/            # Request/response handlers for all API modules
│   ├── middleware/             # JWT auth, role RBAC, CSRF protection, validation, MySQL error mapper
│   ├── routes/                 # Modular Express routers
│   ├── scripts/
│   │   ├── migrate.js          # Idempotent FK, unique constraint & USER_ACCOUNT migration
│   │   ├── createAdmin.js      # Initial ADMIN bootstrap CLI
│   │   └── verifyLiveDb.js     # End-to-end live MySQL integration verification script
│   ├── services/               # Transactional & period-balance business logic
│   ├── tests/                  # Automated unit/HTTP test suite (node --test)
│   ├── utils/                  # AppError, asyncHandler, input validators
│   ├── .env.example
│   ├── package.json
│   └── server.js
└── frontend/
    ├── src/
    │   ├── api/                # Axios client (CSRF + credentials) and endpoint wrappers
    │   ├── components/         # Reusable UI primitives (StatCard, StatusBadge, Modal, DataState)
    │   ├── context/            # AuthContext for session restoration & auth actions
    │   ├── hooks/              # useAuth hook
    │   ├── layouts/            # Responsive dark-navy sidebar DashboardLayout
    │   ├── pages/              # Landing, Login, Admin, Prosumer, Consumer, Marketplace, Settlements, Analytics
    │   ├── routes/             # Role-aware ProtectedRoute guard
    │   └── utils/              # kWh, INR currency, and date formatters
    ├── .env.example
    ├── package.json
    └── vite.config.js
```

> **Important:** Do **not** run `dbcreate.sql`—it contains an unrelated `DROP DATABASE world_layoffs;` statement.

---

## Database Architecture & Business Rules

### Core Tables (`solar_microgrid_db`)

| Table | Responsibility | Key Constraints |
|---|---|---|
| `HOUSEHOLD` | Household owner, address, energy role | `Role IN ('PROSUMER', 'CONSUMER', 'BOTH')` |
| `MICROGRID_METER` | Smart meters linked 1:1 to households | `UQ_METER_HOUSEHOLD` (`UNIQUE(HouseID)`), `UNIQUE(MeterNumber)`, `FK_METER_HOUSEHOLD` (`ON DELETE CASCADE`), `MeterStatus IN ('ACTIVE', 'INACTIVE', 'MAINTENANCE')` |
| `ENERGY_GENERATION` | Solar generation logs (kWh) | `FK_GENERATION_METER` (`ON DELETE CASCADE`), `UnitsGenerated >= 0` |
| `ENERGY_CONSUMPTION` | Electricity demand logs (kWh) | `FK_CONSUMPTION_METER` (`ON DELETE CASCADE`), `UnitsConsumed >= 0` |
| `P2P_CONTRACT` | Peer-to-peer trading contracts | `CHK_DIFFERENT_HOUSES` (`SellerHouseID <> BuyerHouseID`), `FK_CONTRACT_SELLER` & `FK_CONTRACT_BUYER` (`ON DELETE RESTRICT`), `UnitsAgreed > 0`, `PricePerUnit > 0`, `ContractStatus IN ('ACTIVE', 'COMPLETED', 'CANCELLED')`, `BEFORE INSERT` trigger `CHECK_SELLER` |
| `MONTHLY_SETTLEMENT` | Monthly kWh reconciliation per contract | `FK_SETTLEMENT_CONTRACT` (`ON DELETE CASCADE`), `UnitsTransferred >= 0`, `SettlementStatus IN ('PENDING', 'PAID', 'FAILED')` |
| `USER_ACCOUNT` | Application login accounts & permissions | `UNIQUE(Email)`, `UserRole IN ('ADMIN', 'PROSUMER', 'CONSUMER')`, `AccountStatus IN ('ACTIVE', 'INACTIVE')`, `FK_USER_HOUSEHOLD` (`ON DELETE RESTRICT`), triggers `TRG_USER_ACCOUNT_BI` & `TRG_USER_ACCOUNT_BU` |

### Key Separation & Enforcement Rules
- **Energy Role vs. App Role**: `HOUSEHOLD.Role` (`PROSUMER`, `CONSUMER`, `BOTH`) governs energy trading eligibility; `USER_ACCOUNT.UserRole` (`ADMIN`, `PROSUMER`, `CONSUMER`) governs application authorization.
- **Database Trigger `CHECK_SELLER`**: Rejects contract insertion with `SQLSTATE '45000'` (`Seller must be a prosumer with an active meter`) unless the seller household has `Role IN ('PROSUMER', 'BOTH')` and an `ACTIVE` smart meter.
- **Account-Household Trigger Invariant**: `TRG_USER_ACCOUNT_BI` and `TRG_USER_ACCOUNT_BU` enforce `HouseID IS NULL` for `ADMIN` and `HouseID IS NOT NULL` for `PROSUMER`/`CONSUMER`.
- **Period-Matched Surplus**: Surplus (`Generation - Consumption`) and deficit (`Consumption - Generation`) are calculated per household within the matching reporting month or selected date range rather than subtracting unrelated lifetime totals.

---

## Prerequisites

- **Node.js** `v18+` (developed and tested on `v22.24.0`) and **npm** (`10.x`)
- **MySQL 8.x** with the existing `solar_microgrid_db` schema (six core tables + `CHECK_SELLER` trigger + `CHK_DIFFERENT_HOUSES`) already initialized via MySQL Workbench

---

## Setup & Installation

### 1. Back Up Existing Database

Before running any migration script, take a backup of `solar_microgrid_db`:

```bash
mysqldump -u root -p --routines --triggers solar_microgrid_db > solar_microgrid_backup.sql
```

### 2. Configure Backend Environment

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` with your local MySQL credentials and a strong random `JWT_SECRET` (minimum 16 characters; 64+ hex characters recommended):

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=solar_microgrid_db
JWT_SECRET=replace_with_a_64_char_cryptographically_random_secret
JWT_EXPIRES_IN=1d
FRONTEND_URL=http://localhost:5173
NODE_ENV=development
```

### 3. Install Backend Dependencies & Run Migration

```bash
cd backend
npm install
npm run migrate:dry-run
npm run migrate
```

> **Windows PowerShell Note:** If `npm` script execution is restricted by PowerShell execution policy (`npm.ps1 cannot be loaded`), run `npm.cmd` instead of `npm` (e.g., `npm.cmd install`, `npm.cmd run migrate`).

`migrate.js` validates for orphan foreign keys and duplicate `HouseID` assignments in `MICROGRID_METER` before making any schema change, skips already-applied constraints idempotently, preserves all 6 core tables and `CHECK_SELLER`, and creates `USER_ACCOUNT` with its triggers.

### 4. Create the Initial Admin Account

Public admin registration is intentionally disabled. Bootstrap the first administrator using `createAdmin.js`:

```bash
cd backend
npm run create-admin -- --name "Grid Admin" --email "admin@solargrid.local" --password "YourStrongPassword123!"
```

*(You can also run `npm run create-admin` interactively without flags.)*

Once logged into the frontend as `ADMIN`, navigate to **User Accounts** (`/admin/users`) to provision `PROSUMER` and `CONSUMER` login accounts linked to registered households.

### 5. Configure & Install Frontend

```bash
cd frontend
cp .env.example .env
npm install
```

Default `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## Running the Application

Start both servers in separate terminals:

**Terminal 1 — Backend API (`http://localhost:5000`)**
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend Client (`http://localhost:5173`)**
```bash
cd frontend
npm run dev
```

Open **`http://localhost:5173`** in your browser.

---

## Testing & Verification

### Backend Automated Unit & Security Tests
Runs HTTP/controller/middleware tests using `node --test` (no live DB mutations):

```bash
cd backend
npm test
```

### Backend Live Database End-to-End Verification
Tests live MySQL connectivity, login/logout, CSRF, RBAC, CRUD, `CHECK_SELLER` trigger, `CHK_DIFFERENT_HOUSES`, settlement over-allocation protection, and dashboard aggregations using isolated temporary test rows that are cleaned up automatically:

```bash
cd backend
npm run verify:live
```

### Frontend Production Build

```bash
cd frontend
npm run build
```

---

## REST API Overview

| Group | Endpoints | Access |
|---|---|---|
| **Health** | `GET /api/health` | Public |
| **Auth & Users** | `GET /api/auth/csrf-token`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Public (`csrf-token`, `login`) / Authenticated |
| **Admin User Mgmt** | `GET /api/auth/users`, `POST /api/auth/users`, `PATCH /api/auth/users/:id/status` | `ADMIN` |
| **Households** | `GET /api/households`, `GET /api/households/:id`, `POST /api/households`, `PUT /api/households/:id`, `DELETE /api/households/:id` | Read: Scoped (`ADMIN` all, others own) · Write: `ADMIN` |
| **Smart Meters** | `GET /api/meters`, `GET /api/meters/:id`, `POST /api/meters`, `PUT /api/meters/:id`, `DELETE /api/meters/:id` | Read: Scoped · Write: `ADMIN` |
| **Generation** | `GET /api/generation`, `GET /api/generation/balance`, `GET /api/generation/:id`, `POST /api/generation` | `ADMIN`, `PROSUMER` (own meter) · `CONSUMER` blocked (`403`) |
| **Consumption** | `GET /api/consumption`, `GET /api/consumption/:id`, `POST /api/consumption` | `ADMIN` (all) · `PROSUMER`, `CONSUMER` (own meter) |
| **P2P Contracts** | `GET /api/contracts`, `GET /api/contracts/eligible-sellers`, `GET /api/contracts/participants`, `GET /api/contracts/:id`, `POST /api/contracts`, `PUT /api/contracts/:id`, `DELETE /api/contracts/:id` | Authenticated (scoped by household participation & role rules; `DELETE` `ADMIN` only) |
| **Settlements** | `GET /api/settlements`, `GET /api/settlements/:id`, `POST /api/settlements`, `PUT /api/settlements/:id` | Read: Scoped · Write: `ADMIN` |
| **Dashboard & Reports** | `GET /api/dashboard/summary`, `GET /api/dashboard/generation`, `GET /api/dashboard/consumption`, `GET /api/dashboard/trading`, `GET /api/dashboard/recent-activity`, `GET /api/dashboard/energy-balance` | Authenticated (scoped by `USER_ACCOUNT.UserRole` & `HouseID`) |

---

## Security Model

- **HTTP-Only JWT Cookie (`solargrid_token`)**: JWT tokens are stored in `HttpOnly`, `SameSite=Lax` cookies (`Secure` enabled when `NODE_ENV=production`) and re-validated against `USER_ACCOUNT.AccountStatus` on every request.
- **Double-Submit Cookie CSRF Protection**: State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`, excluding `/api/auth/login`) validate `Origin` against `FRONTEND_URL` and require `X-XSRF-TOKEN` to match the `XSRF-TOKEN` cookie using constant-time comparison.
- **CORS & Headers**: Strict single-origin CORS (`FRONTEND_URL`) with `credentials: true` and `helmet` HTTP security headers.
- **Rate Limiting & Password Hashing**: Login endpoint is rate-limited via `express-rate-limit`; passwords are hashed with `bcryptjs` (cost factor 12).
- **SQL Injection Prevention**: Every SQL statement uses parameterized `?` placeholders via `mysql2/promise`.
- **Safe Error Handling**: Database credentials, password hashes, JWT secrets, and stack traces are never returned in API error payloads; MySQL trigger (`1644`), `CHECK` (`3819`), duplicate (`1062`), and foreign-key (`1451` / `1452`) errors map to structured JSON responses.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

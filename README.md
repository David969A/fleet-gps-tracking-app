# FleetPulse GPS

## Application for Monitoring Vehicle Fleets through GPS Tracking

FleetPulse GPS is a Dockerized local MVP for an Economics bachelor thesis. It presents a realistic SaaS-style fleet platform where GPS visibility, operational control, fuel and maintenance expenses, alerts, and management reports are part of the same business decision workflow.

The demo targets small and medium-sized delivery, logistics, transport, field service, rental, and multi-vehicle operations.

## Product Purpose

The application is intentionally more than a map. It connects telemetry and route history with:

- Live fleet visibility and vehicle status.
- Driver, vehicle, tracker device, trip, and geofence workflows.
- Fuel receipts and preventive maintenance tasks.
- Economic KPIs such as operational cost, cost per kilometer, expense distribution, activity, and utilization.
- Administrative compliance through vehicle document expiration tracking.
- Privacy-aware organization roles and GPS data retention.

## Tech Stack

- Frontend: React, Vite, React Router, Axios, regular CSS, Recharts, React-Leaflet, Leaflet, OpenStreetMap tiles, Socket.IO client.
- Backend: Node.js, Express, JavaScript, REST API, Socket.IO, JWT, bcrypt, Zod validation.
- Data: PostgreSQL, Prisma ORM, Prisma migration and seed data.
- DevOps: Docker Compose services for frontend, backend, PostgreSQL, simulator, and pgAdmin.

## Architecture

The backend stores tenants as organizations. Users belong to one organization and carry one of these roles:

- `OWNER` or `ADMIN`: full data and settings access.
- `MANAGER` or `DISPATCHER`: operational write access.
- `VIEWER`: read-only dashboard, map, and report access.

REST endpoints apply JWT authentication, tenant scoping, validation, role checks for mutations, and centralized error responses. Live tracking events are emitted through Socket.IO organization rooms so location updates do not leak across tenants.

Tracker telemetry follows a device-style workflow:

1. A tracker sends `POST /api/telemetry/location` with `deviceCode`, `deviceToken`, GPS values, odometer, fuel level, and timestamp.
2. The backend validates device credentials and coordinates.
3. It stores a `LocationPing`, updates the assigned vehicle and tracker state, evaluates speed, fuel, and geofence alerts, then emits live events.
4. The React map receives events and updates markers and selected route trails without refresh.

## Folder Structure

```text
fleet-gps-tracking-app/
  backend/
    prisma/
      migrations/
      schema.prisma
      seed.js
    src/
      jobs/
      middleware/
      routes/
      services/
      simulator.js
      server.js
    Dockerfile
    .env.example
  frontend/
    public/images/fleet-hero.png
    src/
      auth/
      components/
      pages/
      services/
    Dockerfile
    nginx.conf
    .env.example
  docker-compose.yml
  README.md
```

## Main Features

- Public landing, features, pricing, project purpose, and privacy pages.
- Registration that creates an organization and owner account.
- Login, logout, persistent JWT session, current-user endpoint, and protected application routes.
- KPI dashboard with live status counts, distance, fuel and maintenance spend, charts, recent alerts, upcoming maintenance, trip history, and abnormal vehicles.
- Full fleet map with live vehicle markers, marker filtering, driver filtering, geofence circles, selected vehicle panel, and route trail.
- Vehicles CRUD, vehicle detail history, driver CRUD and assignments, and tracker device assignment.
- Trips list, filters, trip detail statistics, and route map.
- Circular geofence CRUD with telemetry entry and exit alerts.
- Alert list filters and acknowledgement.
- Maintenance task CRUD, due work, completion, cost reporting.
- Fuel entry CRUD and per-vehicle cost history.
- Reports page with filters, economic interpretation, cost and activity charts, per-vehicle operating cost table, and CSV export.
- Driver Behavior & Safety Score module with score ranking, risky event history, driver detail integration, and preventable risk cost estimates.
- Route Planning, Delivery Jobs & Dispatch module with delivery/service jobs, planned multi-stop routes, driver/vehicle assignment, route progress tracking, and planned-vs-actual efficiency reporting.
- Vehicle Utilization & Operational Efficiency module with overuse/underuse detection, moving/idle/offline time, activity trends, and cost-vs-utilization reporting.
- Fleet Cost Centers, Profitability & Financial Performance module with generic expenses, cost per km, cost per trip, revenue estimates, profitability, cost centers, and CSV exports.
- Fleet Documents & Expiration Management module with insurance, inspection, registration, tax, leasing, warranty, and other document deadlines.
- Organization data retention setting plus a backend purge utility for expired detailed GPS pings.

## Driver Behavior & Safety Score

The safety module turns raw telemetry into a modern fleet telematics view. The backend creates `DriverBehaviorEvent` records for:

- `SPEEDING`
- `HARSH_BRAKING`
- `HARSH_ACCELERATION`
- `EXCESSIVE_IDLE`
- `HARSH_CORNERING`

Events are linked to the organization, vehicle, and assigned driver when one exists. If a vehicle has no assigned driver, the event still contributes to vehicle and organization risk analysis.

Safety scoring is intentionally simple and explainable for thesis presentation:

1. Start from `100`.
2. Subtract penalty points for behavior events during the selected period.
3. Speeding severity changes the penalty: low events are lighter, high events are more severe.
4. Harsh braking and acceleration reduce the score because they indicate tire, brake, fuel, and incident risk.
5. Excessive idle reduces the score based on idle minutes because it represents wasted operating time and fuel.
6. The final score is clamped between `0` and `100`.

The Safety page shows fleet average score, riskiest driver, best driver, speeding count, harsh braking count, idle time, event charts, driver ranking, recent events, and an estimated preventable risk cost. The Dashboard also includes a compact driver safety snapshot.

## Route Planning, Delivery Jobs & Dispatch

Dispatch jobs are operational tasks such as deliveries, pickups, field-service visits, or customer stops. Each job stores schedule, customer details, priority, status, address, and coordinates.

Planned routes group multiple stops for one vehicle and optional driver. A route can be:

- `DRAFT`
- `ASSIGNED`
- `ACTIVE`
- `COMPLETED`

Stops can come from dispatch jobs or from manual coordinates. The MVP estimates route distance with haversine distance between ordered stops and uses a simple nearest-neighbor option when building a route from pending jobs. This is intentionally isolated in the dispatch service so a real routing/optimization API can replace it later.

Route completion is tracked through stop statuses:

- `PENDING`
- `ARRIVED`
- `COMPLETED`
- `SKIPPED`

When an active route's vehicle sends GPS telemetry, the backend checks whether the vehicle is within the configured arrival radius of a planned stop. If it is close, the stop is marked `ARRIVED` and the frontend receives a live `route:progress` event. If a later stop is reached before earlier pending stops, the earlier stops are marked `SKIPPED` and their jobs become failed, which creates a simple route-following signal for the MVP.

Reports include jobs completed per period, route completion rate, average jobs per vehicle, planned-vs-actual route distance, planned-vs-actual duration, and routes with the biggest deviations.

## Vehicle Utilization & Operational Efficiency

The utilization module helps answer whether fleet assets are producing operational value or carrying cost without enough activity. It combines completed trips and GPS telemetry pings to estimate:

- Active days during the selected interval.
- Moving time, idle time, parked or inactive time, and offline time.
- Distance traveled, trips completed, average daily distance, and average trip duration.
- Utilization rate by vehicle and for the fleet.

The MVP uses an explainable thesis-friendly formula:

```text
Utilization Rate = moving time / monitored operational availability * 100
```

Monitored operational availability is counted as `8` operational hours for each day where the vehicle has trips or telemetry. If a vehicle has no activity, it is measured against the full selected interval so unused assets are visible. Idle time is not counted as productive utilization because it usually represents waiting, dispatch friction, fuel waste, or poor route timing.

The Fleet Utilization page shows:

- Average fleet utilization.
- Most utilized and least utilized vehicles.
- Total moving, idle, and offline hours.
- Underused vehicles and potentially overloaded vehicles.
- Utilization by vehicle, moving vs idle time, daily activity trend, and distance per active day.
- Rule-based operational insights, such as low-use reassignment candidates or high-idle vehicles.

This matters economically because many fleet costs are fixed or semi-fixed: insurance, depreciation, financing, parking, taxes, tracker subscriptions, and maintenance readiness. A vehicle with high cost and low utilization may reduce return on assets, while an overloaded vehicle can create maintenance risk, downtime risk, and service reliability risk. Reports therefore include cost-vs-utilization comparisons and highlight high-cost low-utilization vehicles.

## Fleet Cost Centers, Profitability & Financial Performance

The financial module turns the application into a stronger economic decision-support system. It keeps the existing Fuel and Maintenance modules, then adds a generic `Expense` model for additional cost centers:

- `FUEL`
- `MAINTENANCE`
- `INSURANCE`
- `LEASING`
- `TAX`
- `TOLL`
- `PARKING`
- `OTHER`

Fuel receipts and completed maintenance records still remain in their original modules. Financial analytics combines them with generic expenses so managers can see the full cost picture without losing operational detail.

Optional revenue is tracked on trips and planned routes through estimated and actual revenue fields. This allows simple profitability estimates without requiring a full accounting system.

The main formulas are:

```text
Total cost = fuel expenses + maintenance expenses + generic expenses
Cost per km = total cost / distance traveled
Cost per trip = total cost / completed trips
Profit or loss = estimated or actual revenue - total cost
Maintenance burden = maintenance cost / total cost * 100
```

The Financial Analytics page shows total fleet cost, fuel cost, maintenance cost, cost per km, most expensive vehicle, most cost-efficient vehicle, revenue, profit or loss, expense categories, cost evolution, vehicle financial ranking, high-cost alerts, and expense history. Users can add, edit, delete, and export generic expenses.

This module supports business decision-making by helping managers identify vehicles that are expensive to operate, vehicles with high maintenance burden, vehicles with poor cost per km, and vehicles that combine high cost with low utilization. It supports practical decisions such as route consolidation, replacement planning, maintenance review, insurance/leasing review, and fleet right-sizing.

## Fleet Documents & Expiration Management

The document module adds an administrative compliance layer to the fleet platform. Managers can store vehicle document metadata for:

- `INSURANCE`
- `TECHNICAL_INSPECTION`
- `REGISTRATION`
- `ROAD_TAX`
- `LEASING_CONTRACT`
- `WARRANTY`
- `OTHER`

The MVP is metadata-based: it tracks title, document number, issue date, expiration date, notes, vehicle, and status. File upload is intentionally left as a future extension so the local thesis demo stays simple and reliable.

Document status is calculated from expiration date:

```text
EXPIRED = expiration date is in the past
EXPIRING_SOON = expiration date is within the next 30 days
ACTIVE = expiration date is more than 30 days away
```

The backend refreshes document status when documents are listed or summarized, and creates alerts for important compliance risks:

- `DOCUMENT_EXPIRING`
- `DOCUMENT_EXPIRED`

Examples include insurance expiring soon, expired technical inspection, or missing administrative readiness for a vehicle. The Dashboard shows urgent upcoming expirations, the Fleet Documents page provides filters and CRUD operations, vehicle detail pages show linked documents, and Reports include a fleet compliance overview.

This matters economically because expired insurance, inspection, registration, or road tax can create downtime, fines, failed deliveries, higher administrative risk, and lost vehicle availability.

## Prerequisites

For the recommended path:

- Docker Desktop or another Docker Engine with Docker Compose support.

For manual development outside Docker:

- Node.js 22 or compatible modern Node.js.
- PostgreSQL reachable by the backend `DATABASE_URL`.

## Docker Startup

From this folder:

```bash
docker compose up --build
```

The backend container runs Prisma migrations and seeds the demo fleet automatically if the demo account does not already exist.

Open:

- Frontend: `http://localhost:5173`
- Backend health endpoint: `http://localhost:4000/api/health`
- pgAdmin: `http://localhost:5050`

pgAdmin login:

- Email: `admin@fleetpulse.com`
- Password: `pgadmin_demo`

Register the PostgreSQL server in pgAdmin with:

- Host: `db`
- Port: `5432`
- Database: `fleet_tracking`
- Username: `fleet`
- Password: `fleet_password`

Stop the stack with:

```bash
docker compose down
```

Remove the persisted PostgreSQL volume for a fresh demo database:

```bash
docker compose down -v
```

## Demo Credentials

Seeded users share the presentation password:

| Role    | Email                   | Password    |
| ------- | ----------------------- | ----------- |
| Admin   | `admin@fleetdemo.com`   | `Admin123!` |
| Manager | `manager@fleetdemo.com` | `Admin123!` |
| Viewer  | `viewer@fleetdemo.com`  | `Admin123!` |

## Environment Variables

Examples are provided in:

- `backend/.env.example`
- `frontend/.env.example`

Important backend variables:

| Variable                | Purpose                                          |
| ----------------------- | ------------------------------------------------ |
| `DATABASE_URL`          | PostgreSQL connection string for Prisma.         |
| `JWT_SECRET`            | Long secret used to sign JWT access tokens.      |
| `JWT_EXPIRES_IN`        | JWT lifetime such as `7d`.                       |
| `FRONTEND_URL`          | Allowed frontend origin for CORS and Socket.IO.  |
| `SIMULATOR_BACKEND_URL` | REST base URL used by simulator telemetry posts. |
| `SIMULATOR_INTERVAL_MS` | Interval between demo telemetry batches.         |

Frontend variables:

| Variable          | Purpose                                                       |
| ----------------- | ------------------------------------------------------------- |
| `VITE_API_URL`    | Backend API base URL. Docker uses `/api` through nginx proxy. |
| `VITE_SOCKET_URL` | Socket.IO server URL. Docker can use the current origin.      |

## Prisma Commands

Docker handles migration and first-time demo seeding automatically. To run them manually:

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
```

For local development, copy `backend/.env.example` to `backend/.env`, set a PostgreSQL `DATABASE_URL` and a strong `JWT_SECRET`, then run:

```bash
npm run dev
```

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

## GPS Simulator

The Docker Compose stack starts the `simulator` service automatically. It loads seeded demo tracker devices and posts realistic GPS telemetry every few seconds along predefined Bucharest routes.

The simulator:

- Moves five seeded demo vehicles.
- Leaves an offline and a maintenance vehicle available for status demonstrations.
- Sends speed, heading, odometer, fuel level, and recorded time.
- Causes live marker movement, route trail updates, geofence crossing alerts, low fuel alerts, and an occasional speed alert.
- Simulates behavior patterns such as sudden speed drops, rapid acceleration, repeated idle pings, high speed segments, and sharp heading changes. These generate driver behavior events and, for severe cases, operational alerts.
- Works with the seeded active dispatch route. When the simulated vehicle approaches planned stops, the backend updates stop arrival status and emits live route progress events.

Run it manually after the backend and seeded database are ready:

```bash
cd backend
npm run simulator
```

## Key API Routes

- Auth: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- Dashboard: `GET /api/dashboard/summary`
- Vehicles: `GET|POST /api/vehicles`, `GET|PUT|DELETE /api/vehicles/:id`
- Drivers: `GET|POST /api/drivers`, `GET|PUT|DELETE /api/drivers/:id`
- Devices: `GET|POST /api/devices`, `PUT|DELETE /api/devices/:id`
- Telemetry: `POST /api/telemetry/location`
- History: `GET /api/vehicles/:id/locations`, `GET /api/vehicles/:id/route-history`
- Trips: `GET /api/trips`, `GET /api/trips/:id`
- Jobs: `GET|POST /api/jobs`, `GET|PUT|DELETE /api/jobs/:id`, `PUT /api/jobs/:id/complete`
- Planned routes: `GET|POST /api/routes`, `GET|PUT|DELETE /api/routes/:id`, `POST /api/routes/:id/stops`, `PUT /api/routes/:id/stops/reorder`, `PUT /api/routes/:id/stops/:stopId`, `DELETE /api/routes/:id/stops/:stopId`, `PUT /api/routes/:id/assign`, `PUT /api/routes/:id/start`, `PUT /api/routes/:id/complete`
- Geofences: `GET|POST /api/geofences`, `PUT|DELETE /api/geofences/:id`
- Alerts: `GET /api/alerts`, `PUT /api/alerts/:id/acknowledge`
- Maintenance: `GET|POST /api/maintenance`, `PUT|DELETE /api/maintenance/:id`, `PUT /api/maintenance/:id/complete`
- Fuel: `GET|POST /api/fuel`, `PUT|DELETE /api/fuel/:id`
- Documents: `GET|POST /api/documents`, `GET|PUT|DELETE /api/documents/:id`, `GET /api/documents/overview`
- Expenses: `GET|POST /api/expenses`, `PUT|DELETE /api/expenses/:id`
- Financials: `GET /api/financials/overview`, `GET /api/financials/vehicles`, `GET /api/financials/vehicles/:id`, `GET /api/financials/categories`, `GET /api/financials/expenses/export.csv`, `GET /api/financials/vehicles/export.csv`
- Reports: `GET /api/reports/overview`, `GET /api/reports/costs`, `GET /api/reports/vehicles`, `GET /api/reports/costs/export.csv`
- Safety: `GET /api/safety/overview`, `GET /api/safety/drivers`, `GET /api/safety/drivers/:id`, `GET /api/safety/events`, `GET /api/safety/events/:id`, `GET /api/safety/vehicles/:id`
- Utilization: `GET /api/utilization/overview`, `GET /api/utilization/vehicles`, `GET /api/utilization/vehicles/:id`
- Settings: `GET /api/settings`, `PUT /api/settings`

## Main Frontend Routes

- Public: `/`, `/features`, `/pricing`, `/about`, `/privacy`, `/login`, `/register`
- Protected: `/app/dashboard`, `/app/map`, `/app/documents`, `/app/utilization`, `/app/safety`, `/app/jobs`, `/app/routes`, `/app/routes/:id`, `/app/vehicles`, `/app/vehicles/:id`, `/app/drivers`, `/app/trips`, `/app/trips/:id`, `/app/geofences`, `/app/alerts`, `/app/maintenance`, `/app/fuel`, `/app/financials`, `/app/reports`, `/app/settings`

## Presentation Flow

1. Log in as `admin@fleetdemo.com`.
2. Show dashboard KPIs and economic charts.
3. Highlight the dashboard Driver Safety snapshot and explain preventable risk cost.
4. Highlight the dashboard Dispatch operations widget for planned routes, pending jobs, and completion rate.
5. Open Fleet Map and watch simulator-driven markers move.
6. Open Fleet Utilization and compare overused, underused, idle-heavy, and offline vehicles.
7. Open Jobs and show delivery/service tasks with priority, schedule, and route assignment.
8. Open Route Planning, create or inspect a multi-stop route, and start/complete a route.
9. Open an active route detail page and watch stops, vehicle position, planned route line, and route progress.
10. Open Driver Safety and compare riskiest driver, best driver, event charts, and recent behavior events.
11. Select a vehicle and show its utilization score, moving time, idle time, and recent activity trend.
12. Select a driver from Drivers and show the integrated safety score card, risk distribution, and trend.
13. Show vehicles, drivers, tracker devices, geofences, and alert acknowledgement.
14. Open fuel and maintenance pages and explain how costs feed reports.
15. Open Fleet Documents and show active, expiring soon, and expired compliance records.
16. Open Financial Analytics and show cost centers, cost per km, cost per trip, revenue, profit, high-cost alerts, and CSV exports.
17. Open Reports and show cost-vs-utilization, compliance risks, financial outliers, dispatch efficiency, and CSV export.
18. Open Settings and show detailed GPS retention responsibility.

## Future Development

- Hardware tracker protocol adapters and secure per-device token rotation.
- Trip detection directly from telemetry ignition or motion states.
- Advanced geofences, route deviation, long idle detection, and ETA workflows.
- Paid routing API integration for traffic-aware ETAs and route optimization.
- Cost allocation for tolls, insurance, leasing, depreciation, tires, and labor.
- More advanced profitability logic with customer contracts, route-level invoices, driver wage allocation, and depreciation schedules.
- Secure PDF/image document attachments, OCR-assisted metadata entry, and compliance approval workflows.
- Fuel consumption anomaly analytics and emissions indicators.
- Fleet right-sizing, reserve capacity planning, and depreciation-aware utilization targets.
- Coaching workflows for drivers with recurring risk patterns.
- Audit logs, invitation flows, granular permissions, and retention scheduling infrastructure.
- Mobile driver application and dispatch integrations.

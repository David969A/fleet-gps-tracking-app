import { AlertTriangle, Gauge, ShieldAlert, ShieldCheck, TimerReset, UserRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  DateValue,
  ErrorBlock,
  LoadingBlock,
  MetricCard,
  Money,
  NumberValue,
  PageTitle,
  Panel,
  StatusBadge,
  label
} from "../components/ui.jsx";
import { fleetApi, readableError } from "../services/api.js";

const eventTypes = [
  "SPEEDING",
  "HARSH_BRAKING",
  "HARSH_ACCELERATION",
  "EXCESSIVE_IDLE",
  "HARSH_CORNERING"
];

export function SafetyPage() {
  const [overview, setOverview] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [filters, setFilters] = useState({
    startDate: "",
    endDate: "",
    driverId: "",
    vehicleId: "",
    eventType: "",
    severity: ""
  });
  const [state, setState] = useState({ loading: true, error: "" });

  const refresh = useCallback(() => {
    setState({ loading: true, error: "" });
    fleetApi
      .safetyOverview(cleanSafetyFilters(filters))
      .then(setOverview)
      .catch((error) => setState({ loading: false, error: readableError(error) }))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, [filters]);

  useEffect(() => {
    Promise.all([fleetApi.drivers(), fleetApi.vehicles()]).then(([driverRows, vehicleRows]) => {
      setDrivers(driverRows);
      setVehicles(vehicleRows);
    });
  }, []);

  useEffect(() => refresh(), [refresh]);

  return (
    <>
      <PageTitle
        eyebrow="Driver Behavior & Safety Score"
        title="Driver safety analytics"
        description="Telematics-style scoring converts speeding, harsh maneuvers, and idle waste into preventable risk and operating insight."
      />
      <Panel title="Safety filters">
        <div className="toolbar report-filters">
          <input type="date" value={filters.startDate} onChange={(event) => setFilters({ ...filters, startDate: event.target.value })} />
          <input type="date" value={filters.endDate} onChange={(event) => setFilters({ ...filters, endDate: event.target.value })} />
          <select value={filters.driverId} onChange={(event) => setFilters({ ...filters, driverId: event.target.value })}>
            <option value="">All drivers</option>
            {drivers.map((driver) => <option value={driver.id} key={driver.id}>{driver.name}</option>)}
          </select>
          <select value={filters.vehicleId} onChange={(event) => setFilters({ ...filters, vehicleId: event.target.value })}>
            <option value="">All vehicles</option>
            {vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.licensePlate}</option>)}
          </select>
          <select value={filters.eventType} onChange={(event) => setFilters({ ...filters, eventType: event.target.value })}>
            <option value="">All event types</option>
            {eventTypes.map((type) => <option value={type} key={type}>{label(type)}</option>)}
          </select>
          <select value={filters.severity} onChange={(event) => setFilters({ ...filters, severity: event.target.value })}>
            <option value="">All severities</option>
            {["LOW", "MEDIUM", "HIGH"].map((severity) => <option value={severity} key={severity}>{severity}</option>)}
          </select>
        </div>
      </Panel>
      {state.error ? <ErrorBlock message={state.error} /> : null}
      {state.loading || !overview ? <LoadingBlock label="Scoring driver behavior..." /> : <SafetyBody overview={overview} />}
    </>
  );
}

function SafetyBody({ overview }) {
  const { metrics, charts, driverRows, recentEvents } = overview;

  return (
    <>
      <div className="metric-grid safety-metrics">
        <MetricCard
          title="Fleet safety score"
          value={<NumberValue value={metrics.averageFleetSafetyScore} />}
          detail="Average driver score"
          icon={ShieldCheck}
          tone={metrics.averageFleetSafetyScore >= 85 ? "good" : "warn"}
        />
        <MetricCard
          title="Riskiest driver"
          value={metrics.riskiestDriver?.driverName || "No driver"}
          detail={metrics.riskiestDriver ? `Score ${metrics.riskiestDriver.score}` : "No events"}
          icon={ShieldAlert}
          tone="risk"
        />
        <MetricCard
          title="Best driver"
          value={metrics.bestDriver?.driverName || "No driver"}
          detail={metrics.bestDriver ? `Score ${metrics.bestDriver.score}` : "No events"}
          icon={UserRound}
          tone="good"
        />
        <MetricCard title="Speeding events" value={metrics.totalSpeedingEvents} icon={Gauge} tone="warn" />
        <MetricCard title="Harsh braking" value={metrics.totalHarshBrakingEvents} icon={AlertTriangle} tone="risk" />
        <MetricCard title="Idle time" value={<NumberValue value={metrics.totalIdleMinutes} suffix=" min" />} icon={TimerReset} tone="cost" />
        <MetricCard title="Behavior events" value={metrics.totalBehaviorEvents} detail="Selected period" icon={ShieldAlert} />
        <MetricCard
          title="Preventable risk cost"
          value={<Money value={metrics.estimatedPreventableRiskCost} />}
          detail="Demo estimate for fuel, wear, and incident exposure"
          icon={AlertTriangle}
          tone="cost"
        />
      </div>
      <Panel title="Business interpretation">
        <div className="interpretation">
          <p>
            Unsafe driving is treated as an economic signal: speeding and harsh maneuvers increase tire, brake, fuel, and incident exposure.
          </p>
          <p>
            Idle minutes represent wasted vehicle time and avoidable fuel cost, so they reduce the score even when the vehicle is not moving.
          </p>
        </div>
      </Panel>
      <div className="dashboard-grid charts">
        <SafetyChart title="Safety score by driver">
          <BarChart data={charts.scoreByDriver}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis domain={[0, 100]} />
            <Tooltip />
            <Bar dataKey="score" fill="#167c66" radius={[5, 5, 0, 0]} />
          </BarChart>
        </SafetyChart>
        <SafetyChart title="Risk events by type">
          <BarChart data={charts.eventsByType}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="type" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="count" fill="#d04b38" radius={[5, 5, 0, 0]} />
          </BarChart>
        </SafetyChart>
        <SafetyChart title="Risk events over time">
          <LineChart data={charts.eventsOverTime}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Line dataKey="count" stroke="#3556b8" strokeWidth={3} type="monotone" />
          </LineChart>
        </SafetyChart>
        <SafetyChart title="Severity mix">
          <BarChart data={charts.eventsBySeverity}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="severity" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="count" fill="#e2a72f" radius={[5, 5, 0, 0]} />
          </BarChart>
        </SafetyChart>
      </div>
      <div className="dashboard-grid quick-grid">
        <Panel title="Driver score ranking">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Driver</th>
                  <th>Score</th>
                  <th>Risk</th>
                  <th>Speeding</th>
                  <th>Harsh braking</th>
                  <th>Idle</th>
                  <th>Risk cost</th>
                </tr>
              </thead>
              <tbody>
                {driverRows.map((row) => (
                  <tr key={row.driverId}>
                    <td>{row.driverName}</td>
                    <td><strong>{row.score}</strong></td>
                    <td><StatusBadge value={row.riskLevel} /></td>
                    <td>{row.speedingCount}</td>
                    <td>{row.harshBrakingCount}</td>
                    <td><NumberValue value={row.idleMinutes} suffix=" min" /></td>
                    <td><Money value={row.estimatedRiskCost} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title="Recent risky events">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Driver</th>
                  <th>Vehicle</th>
                  <th>Type</th>
                  <th>Severity</th>
                  <th>Value</th>
                </tr>
              </thead>
              <tbody>
                {recentEvents.map((event) => (
                  <tr key={event.id}>
                    <td><DateValue value={event.occurredAt} /></td>
                    <td>{event.driver?.name || "Unassigned"}</td>
                    <td>{event.vehicle.licensePlate}</td>
                    <td>{label(event.eventType)}</td>
                    <td><StatusBadge value={event.severity} /></td>
                    <td>{eventValueLabel(event)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  );
}

function SafetyChart({ title, children }) {
  return (
    <Panel title={title} className="chart-panel">
      <ResponsiveContainer width="100%" height={250}>
        {children}
      </ResponsiveContainer>
    </Panel>
  );
}

function eventValueLabel(event) {
  if (event.eventType === "EXCESSIVE_IDLE") return `${event.eventValue || 0} min`;
  if (event.eventType === "SPEEDING") return `${Math.round(event.eventValue || 0)} km/h`;
  if (event.eventType === "HARSH_CORNERING") return `${Math.round(event.eventValue || 0)} deg`;
  return `${Math.round(event.eventValue || 0)} km/h change`;
}

function cleanSafetyFilters(filters) {
  return Object.fromEntries(
    Object.entries(filters)
      .filter(([, value]) => value)
      .map(([key, value]) => [key, key.endsWith("Date") ? new Date(`${value}T12:00:00`).toISOString() : value])
  );
}


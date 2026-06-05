import { Activity, AlertTriangle, Clock, Gauge, TimerReset, Truck } from "lucide-react";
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
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  MetricCard,
  NumberValue,
  PageTitle,
  Panel,
  StatusBadge,
  label
} from "../components/ui.jsx";
import { fleetApi, readableError } from "../services/api.js";

const statusOptions = ["MOVING", "IDLE", "OFFLINE", "MAINTENANCE"];

export function UtilizationPage() {
  const [overview, setOverview] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [filters, setFilters] = useState({ startDate: "", endDate: "", status: "", vehicleId: "" });
  const [state, setState] = useState({ loading: true, error: "" });

  const refresh = useCallback(() => {
    setState({ loading: true, error: "" });
    fleetApi
      .utilizationOverview(cleanUtilizationFilters(filters))
      .then(setOverview)
      .catch((error) => setState({ loading: false, error: readableError(error) }))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, [filters]);

  useEffect(() => {
    fleetApi.vehicles().then(setVehicles).catch(() => setVehicles([]));
  }, []);

  useEffect(() => refresh(), [refresh]);

  return (
    <>
      <PageTitle
        eyebrow="Vehicle Utilization & Operational Efficiency"
        title="Fleet utilization analytics"
        description="Understand which assets are creating value, which are idle cost centers, and where fleet capacity can be optimized."
      />
      <Panel title="Utilization filters">
        <div className="toolbar report-filters">
          <input type="date" value={filters.startDate} onChange={(event) => setFilters({ ...filters, startDate: event.target.value })} />
          <input type="date" value={filters.endDate} onChange={(event) => setFilters({ ...filters, endDate: event.target.value })} />
          <select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
            <option value="">All statuses</option>
            {statusOptions.map((status) => <option value={status} key={status}>{label(status)}</option>)}
          </select>
          <select value={filters.vehicleId} onChange={(event) => setFilters({ ...filters, vehicleId: event.target.value })}>
            <option value="">All vehicles</option>
            {vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.licensePlate}</option>)}
          </select>
        </div>
      </Panel>
      {state.error ? <ErrorBlock message={state.error} /> : null}
      {state.loading || !overview ? <LoadingBlock label="Calculating vehicle utilization..." /> : <UtilizationBody overview={overview} />}
    </>
  );
}

function UtilizationBody({ overview }) {
  const { metrics, charts, rows, underusedVehicles, overloadedVehicles, insights, formula } = overview;

  return (
    <>
      <div className="metric-grid utilization-metrics">
        <MetricCard
          title="Fleet utilization"
          value={<NumberValue value={metrics.averageFleetUtilization} suffix="%" />}
          detail={`${changeLabel(metrics.utilizationChangePercent)} vs previous period`}
          icon={Gauge}
          tone={metrics.averageFleetUtilization >= 25 ? "good" : "warn"}
        />
        <MetricCard
          title="Most utilized"
          value={metrics.mostUtilizedVehicle?.licensePlate || "No vehicle"}
          detail={metrics.mostUtilizedVehicle ? `${metrics.mostUtilizedVehicle.utilizationRate}% utilization` : "No activity"}
          icon={Truck}
          tone="accent"
        />
        <MetricCard
          title="Least utilized"
          value={metrics.leastUtilizedVehicle?.licensePlate || "No vehicle"}
          detail={metrics.leastUtilizedVehicle ? `${metrics.leastUtilizedVehicle.utilizationRate}% utilization` : "No activity"}
          icon={AlertTriangle}
          tone="risk"
        />
        <MetricCard title="Moving hours" value={<NumberValue value={metrics.totalMovingHours} suffix=" h" />} icon={Activity} tone="good" />
        <MetricCard title="Idle hours" value={<NumberValue value={metrics.totalIdleHours} suffix=" h" />} icon={TimerReset} tone="cost" />
        <MetricCard title="Offline hours" value={<NumberValue value={metrics.totalOfflineHours} suffix=" h" />} icon={Clock} tone="warn" />
        <MetricCard title="Underused vehicles" value={metrics.totalUnderusedVehicles} icon={AlertTriangle} tone="risk" />
        <MetricCard title="Trips completed" value={metrics.totalTrips} detail={`${metrics.totalDistanceKm} km in period`} icon={Truck} />
      </div>
      <Panel title="Operational insights">
        <div className="interpretation">
          {insights.map((insight) => <p key={insight}>{insight}</p>)}
          <p>
            {formula.label}. The demo model uses {formula.operationalDayHours} operational hours per active day so utilization can be compared across vehicles with different schedules.
          </p>
        </div>
      </Panel>
      <div className="dashboard-grid charts">
        <UtilizationChart title="Utilization percentage by vehicle">
          <BarChart data={charts.utilizationByVehicle}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="utilizationRate" fill="#167c66" radius={[5, 5, 0, 0]} />
          </BarChart>
        </UtilizationChart>
        <UtilizationChart title="Moving vs idle time by vehicle">
          <BarChart data={charts.timeByVehicle}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="movingHours" stackId="time" fill="#167c66" radius={[5, 5, 0, 0]} />
            <Bar dataKey="idleHours" stackId="time" fill="#e2a72f" radius={[5, 5, 0, 0]} />
            <Bar dataKey="offlineHours" stackId="time" fill="#d04b38" radius={[5, 5, 0, 0]} />
          </BarChart>
        </UtilizationChart>
        <UtilizationChart title="Daily fleet activity trend">
          <LineChart data={charts.dailyActivityTrend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Line dataKey="movingHours" stroke="#167c66" strokeWidth={3} type="monotone" />
            <Line dataKey="idleHours" stroke="#e2a72f" strokeWidth={3} type="monotone" />
          </LineChart>
        </UtilizationChart>
        <UtilizationChart title="Distance per active day">
          <BarChart data={charts.distancePerActiveDay}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="distanceKm" fill="#3556b8" radius={[5, 5, 0, 0]} />
          </BarChart>
        </UtilizationChart>
      </div>
      <div className="dashboard-grid quick-grid">
        <Panel title="Vehicle efficiency ranking">
          <UtilizationTable rows={rows} />
        </Panel>
        <Panel title="Underused vehicles">
          <CompactVehicleList
            rows={underusedVehicles}
            empty="No underused vehicles in this period."
            detail={(row) => `${row.utilizationRate}% utilization / ${row.averageDailyDistanceKm} km per active day`}
          />
        </Panel>
        <Panel title="Potentially overloaded vehicles">
          <CompactVehicleList
            rows={overloadedVehicles}
            empty="No overload signals in this period."
            detail={(row) => `${row.movingHours} moving hours / ${row.averageDailyDistanceKm} km per active day`}
          />
        </Panel>
      </div>
    </>
  );
}

function UtilizationChart({ title, children }) {
  return (
    <Panel title={title} className="chart-panel">
      <ResponsiveContainer width="100%" height={250}>{children}</ResponsiveContainer>
    </Panel>
  );
}

function UtilizationTable({ rows }) {
  if (!rows.length) {
    return <EmptyBlock message="No vehicle utilization data for this period." />;
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Vehicle</th>
            <th>Status</th>
            <th>Utilization</th>
            <th>Active days</th>
            <th>Moving</th>
            <th>Idle</th>
            <th>Distance</th>
            <th>Trips</th>
            <th>Band</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.vehicleId}>
              <td>
                <strong>{row.licensePlate}</strong>
                <br />
                <span className="muted">{row.driverName}</span>
              </td>
              <td><StatusBadge value={row.status} /></td>
              <td><strong><NumberValue value={row.utilizationRate} suffix="%" /></strong></td>
              <td>{row.activeDays}</td>
              <td><NumberValue value={row.movingHours} suffix=" h" /></td>
              <td><NumberValue value={row.idleHours} suffix=" h" /></td>
              <td><NumberValue value={row.distanceKm} suffix=" km" /></td>
              <td>{row.tripsCompleted}</td>
              <td><StatusBadge value={row.utilizationBand} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CompactVehicleList({ rows, empty, detail }) {
  if (!rows.length) {
    return <EmptyBlock message={empty} />;
  }

  return (
    <div className="quick-rows">
      {rows.map((row) => (
        <article key={row.vehicleId}>
          <div>
            <strong>{row.licensePlate}</strong>
            <span>{detail(row)}</span>
          </div>
          <StatusBadge value={row.utilizationBand} />
        </article>
      ))}
    </div>
  );
}

function changeLabel(value) {
  if (!value) return "0 pp";
  return `${value > 0 ? "+" : ""}${value} pp`;
}

function cleanUtilizationFilters(filters) {
  return Object.fromEntries(
    Object.entries(filters)
      .filter(([, value]) => value)
      .map(([key, value]) => [key, key.endsWith("Date") ? new Date(`${value}T12:00:00`).toISOString() : value])
  );
}

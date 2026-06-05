import { Download, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { useAuth } from "../auth/AuthContext.jsx";
import {
  DateValue,
  ErrorBlock,
  LoadingBlock,
  MetricCard,
  Money,
  Notice,
  NumberValue,
  PageTitle,
  Panel,
  StatusBadge
} from "../components/ui.jsx";
import { api, fleetApi, readableError } from "../services/api.js";

export function ReportsPage() {
  const [overview, setOverview] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [filters, setFilters] = useState({ startDate: "", endDate: "", vehicleId: "", driverId: "" });
  const [state, setState] = useState({ loading: true, error: "" });
  const [notice, setNotice] = useState(null);

  const reportParams = cleanReportFilters(filters);
  const refresh = useCallback(() => {
    setState({ loading: true, error: "" });
    fleetApi.reportOverview(reportParams)
      .then(setOverview)
      .catch((error) => setState({ loading: false, error: readableError(error) }))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, [filters.startDate, filters.endDate, filters.vehicleId, filters.driverId]);

  useEffect(() => {
    Promise.all([fleetApi.vehicles(), fleetApi.drivers()]).then(([vehicleRows, driverRows]) => {
      setVehicles(vehicleRows);
      setDrivers(driverRows);
    });
  }, []);

  useEffect(() => refresh(), [refresh]);

  async function exportCsv() {
    try {
      const response = await api.get("/reports/costs/export.csv", {
        params: reportParams,
        responseType: "blob"
      });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "fleet-operating-costs.csv";
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice({ message: "Operating cost CSV exported." });
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Economic analytics"
        title="Reports for fleet decisions"
        description="Operational cost, utilization, expense distribution, and trip activity by selected period."
        actions={<button className="button" onClick={exportCsv}><Download size={16} /> Export CSV</button>}
      />
      <Notice notice={notice} />
      <Panel title="Report filters">
        <div className="toolbar report-filters">
          <input type="date" value={filters.startDate} onChange={(event) => setFilters({ ...filters, startDate: event.target.value })} />
          <input type="date" value={filters.endDate} onChange={(event) => setFilters({ ...filters, endDate: event.target.value })} />
          <select value={filters.vehicleId} onChange={(event) => setFilters({ ...filters, vehicleId: event.target.value })}>
            <option value="">All vehicles</option>
            {vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.licensePlate}</option>)}
          </select>
          <select value={filters.driverId} onChange={(event) => setFilters({ ...filters, driverId: event.target.value })}>
            <option value="">All drivers</option>
            {drivers.map((driver) => <option value={driver.id} key={driver.id}>{driver.name}</option>)}
          </select>
        </div>
      </Panel>
      {state.error ? <ErrorBlock message={state.error} /> : null}
      {state.loading || !overview ? <LoadingBlock label="Building economic report..." /> : <ReportBody overview={overview} />}
    </>
  );
}

function ReportBody({ overview }) {
  const { metrics, charts, vehicleRows, routeRows = [], period, utilization = {}, financial = {}, compliance = {} } = overview;
  const utilizationRows = utilization.rows || [];
  const highCostLowUtilization = utilization.highCostLowUtilization || [];
  const financialMetrics = financial.metrics || {};
  const financialCharts = financial.charts || {};
  const financialAlerts = financial.highCostAlerts || [];
  const complianceMetrics = compliance.metrics || {};
  const complianceRows = compliance.complianceRows || [];
  const upcomingDocuments = compliance.upcoming || [];

  return (
    <>
      <div className="metric-grid report-metrics">
        <MetricCard title="Total kilometers" value={<NumberValue value={metrics.totalDistanceKm} suffix=" km" />} detail="Fleet efficiency base" />
        <MetricCard title="Total trips" value={metrics.totalTrips} detail="Vehicle utilization" />
        <MetricCard title="Fuel spending" value={<Money value={metrics.totalFuelCost} />} tone="cost" />
        <MetricCard title="Maintenance spending" value={<Money value={metrics.totalMaintenanceCost} />} tone="cost" />
        <MetricCard title="Operational cost" value={<Money value={metrics.estimatedOperatingCost} />} tone="risk" />
        <MetricCard title="Cost per km" value={<Money value={metrics.averageCostPerKm} />} tone="good" />
        <MetricCard title="Alerts in period" value={metrics.alertCount} detail="Operational attention" />
        <MetricCard title="Average trip speed" value={<NumberValue value={metrics.averageTripSpeedKmh} suffix=" km/h" />} />
        <MetricCard title="Jobs completed" value={metrics.jobsCompleted} detail="Dispatch throughput" />
        <MetricCard title="Route completion rate" value={<NumberValue value={metrics.routeCompletionRate} suffix="%" />} tone="good" />
        <MetricCard title="Average jobs / vehicle" value={<NumberValue value={metrics.averageJobsPerVehicle} />} />
        <MetricCard title="Route efficiency" value={<NumberValue value={metrics.averageRouteEfficiencyPercent} suffix="%" />} tone="accent" />
        <MetricCard title="Fleet utilization" value={<NumberValue value={metrics.averageFleetUtilization} suffix="%" />} detail="Moving time / availability" tone="good" />
        <MetricCard title="High-cost low-use" value={metrics.highCostLowUtilizationCount} detail="Potential efficiency problems" tone="risk" />
        <MetricCard title="Full fleet cost" value={<Money value={financialMetrics.totalFleetCost} />} detail="Fuel, maintenance, and expenses" tone="cost" />
        <MetricCard title="Estimated profit" value={<Money value={financialMetrics.profit} />} detail="Optional revenue minus cost" tone={financialMetrics.profit >= 0 ? "good" : "risk"} />
        <MetricCard title="Compliance rate" value={<NumberValue value={complianceMetrics.complianceRate} suffix="%" />} detail="Active documents share" tone="good" />
        <MetricCard title="Expired documents" value={complianceMetrics.expiredDocuments || 0} detail="Administrative risk" tone="risk" />
      </div>
      <Panel title="Economic interpretation">
        <div className="interpretation">
          <p>
            Period <DateValue value={period.start} withTime={false} /> to <DateValue value={period.end} withTime={false} />.
            The highest tracked operating cost belongs to <strong>{metrics.mostExpensiveVehicle?.licensePlate || "no vehicle yet"}</strong>.
          </p>
          <p>
            Lowest activity is <strong>{metrics.lowestActivityVehicle?.licensePlate || "not available"}</strong>, useful when comparing
            asset utilization against fixed ownership and service costs.
          </p>
          <p>
            Utilization links asset cost to value creation: vehicles with high operating cost and low use may be candidates for reassignment,
            route consolidation, or replacement planning.
          </p>
        </div>
      </Panel>
      <div className="dashboard-grid charts">
        <ReportChart title="Cost per vehicle">
          <BarChart data={vehicleRows}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="licensePlate" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="operatingCost" fill="#d04b38" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ReportChart>
        <ReportChart title="Distance per vehicle">
          <BarChart data={vehicleRows}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="licensePlate" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="distanceKm" fill="#167c66" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ReportChart>
        <ReportChart title="Fuel cost trend">
          <LineChart data={charts.fuelCostTrend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Line dataKey="value" stroke="#3556b8" strokeWidth={3} type="monotone" />
          </LineChart>
        </ReportChart>
        <ReportChart title="Trip activity by day">
          <BarChart data={charts.activityByDay}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="value" fill="#e2a72f" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ReportChart>
        <ReportChart title="Jobs completed per day">
          <BarChart data={charts.jobsCompletedTrend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="value" fill="#167c66" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ReportChart>
        <ReportChart title="Planned vs actual route distance">
          <BarChart data={charts.routeDistanceEfficiency}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="planned" fill="#3556b8" radius={[5, 5, 0, 0]} />
            <Bar dataKey="actual" fill="#d04b38" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ReportChart>
        <ReportChart title="Cost vs utilization">
          <ComposedChart data={charts.costVsUtilization}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis yAxisId="cost" />
            <YAxis yAxisId="utilization" orientation="right" />
            <Tooltip />
            <Legend />
            <Bar yAxisId="cost" dataKey="operatingCost" fill="#d04b38" radius={[5, 5, 0, 0]} />
            <Line yAxisId="utilization" dataKey="utilizationRate" stroke="#167c66" strokeWidth={3} type="monotone" />
          </ComposedChart>
        </ReportChart>
        <ReportChart title="Expense categories">
          <BarChart data={financialCharts.expensesByCategory || []}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="category" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="amount" fill="#d04b38" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ReportChart>
        <ReportChart title="Revenue vs cost">
          <ComposedChart data={financialCharts.revenueVsCost || []}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Bar dataKey="totalExpense" fill="#d04b38" radius={[5, 5, 0, 0]} />
            <Bar dataKey="revenue" fill="#167c66" radius={[5, 5, 0, 0]} />
            <Line dataKey="profit" stroke="#3556b8" strokeWidth={3} type="monotone" />
          </ComposedChart>
        </ReportChart>
      </div>
      <Panel title="Expenses distribution and utilization">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Distance</th>
                <th>Trips</th>
                <th>Fuel</th>
                <th>Maintenance</th>
                <th>Operating cost</th>
                <th>Cost / km</th>
                <th>Alerts</th>
              </tr>
            </thead>
            <tbody>
              {vehicleRows.map((row) => (
                <tr key={row.vehicleId}>
                  <td>{row.licensePlate}</td>
                  <td><NumberValue value={row.distanceKm} suffix=" km" /></td>
                  <td>{row.trips}</td>
                  <td><Money value={row.fuelCost} /></td>
                  <td><Money value={row.maintenanceCost} /></td>
                  <td><Money value={row.operatingCost} /></td>
                  <td><Money value={row.costPerKm} /></td>
                  <td>{row.alerts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Financial performance concerns">
        {financialAlerts.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Total cost</th>
                  <th>Cost / km</th>
                  <th>Maintenance share</th>
                  <th>Utilization</th>
                  <th>Profit</th>
                </tr>
              </thead>
              <tbody>
                {financialAlerts.map((row) => (
                  <tr key={row.vehicleId}>
                    <td>{row.licensePlate}</td>
                    <td><Money value={row.totalExpense} /></td>
                    <td><Money value={row.costPerKm} /></td>
                    <td><NumberValue value={row.maintenanceSharePercent} suffix="%" /></td>
                    <td><NumberValue value={row.utilizationRate} suffix="%" /></td>
                    <td><Money value={row.profit} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No financial outliers for this filter.</p>
        )}
      </Panel>
      <Panel title="Fleet compliance overview">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Total docs</th>
                <th>Active</th>
                <th>Expiring soon</th>
                <th>Expired</th>
                <th>Compliance score</th>
              </tr>
            </thead>
            <tbody>
              {complianceRows.map((row) => (
                <tr key={row.vehicleId}>
                  <td>{row.licensePlate}</td>
                  <td>{row.totalDocuments}</td>
                  <td>{row.active}</td>
                  <td>{row.expiringSoon}</td>
                  <td>{row.expired}</td>
                  <td><NumberValue value={row.complianceScore} suffix="%" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Upcoming document deadlines">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Document</th>
                <th>Type</th>
                <th>Expiration</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {upcomingDocuments.map((document) => (
                <tr key={document.id}>
                  <td>{document.vehicle.licensePlate}</td>
                  <td>{document.title}</td>
                  <td>{document.documentType.replaceAll("_", " ")}</td>
                  <td><DateValue value={document.expirationDate} withTime={false} /></td>
                  <td><StatusBadge value={document.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="High-cost low-utilization vehicles">
        {highCostLowUtilization.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Operating cost</th>
                  <th>Utilization</th>
                  <th>Active days</th>
                  <th>Moving</th>
                  <th>Idle</th>
                  <th>Cost / utilization point</th>
                  <th>Efficiency signal</th>
                </tr>
              </thead>
              <tbody>
                {highCostLowUtilization.map((row) => (
                  <tr key={row.vehicleId}>
                    <td>{row.licensePlate}</td>
                    <td><Money value={row.operatingCost} /></td>
                    <td><NumberValue value={row.utilizationRate} suffix="%" /></td>
                    <td>{row.activeDays}</td>
                    <td><NumberValue value={row.movingHours} suffix=" h" /></td>
                    <td><NumberValue value={row.idleHours} suffix=" h" /></td>
                    <td><Money value={row.costPerUtilizationPoint} /></td>
                    <td>High cost with below-average use</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No high-cost low-utilization vehicles for this filter.</p>
        )}
      </Panel>
      <Panel title="Cost and utilization comparison">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Operating cost</th>
                <th>Cost / km</th>
                <th>Utilization</th>
                <th>Moving</th>
                <th>Idle</th>
                <th>Active days</th>
              </tr>
            </thead>
            <tbody>
              {utilizationRows.map((row) => (
                <tr key={row.vehicleId}>
                  <td>{row.licensePlate}</td>
                  <td><Money value={row.operatingCost} /></td>
                  <td><Money value={row.costPerKm} /></td>
                  <td><NumberValue value={row.utilizationRate} suffix="%" /></td>
                  <td><NumberValue value={row.movingHours} suffix=" h" /></td>
                  <td><NumberValue value={row.idleHours} suffix=" h" /></td>
                  <td>{row.activeDays}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Route efficiency and deviations">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Route</th>
                <th>Vehicle</th>
                <th>Status</th>
                <th>Stops</th>
                <th>Planned km</th>
                <th>Actual km</th>
                <th>Deviation</th>
                <th>Planned min</th>
                <th>Actual min</th>
                <th>Efficiency</th>
              </tr>
            </thead>
            <tbody>
              {routeRows.map((row) => (
                <tr key={row.routeId}>
                  <td>{row.title}</td>
                  <td>{row.vehicle}</td>
                  <td>{row.status}</td>
                  <td>{row.stopCount}</td>
                  <td><NumberValue value={row.estimatedDistanceKm} /></td>
                  <td><NumberValue value={row.actualDistanceKm} /></td>
                  <td>{row.distanceDeviationKm === null ? "Not completed" : <NumberValue value={row.distanceDeviationKm} suffix=" km" />}</td>
                  <td>{row.estimatedDurationMinutes}</td>
                  <td>{row.actualDurationMinutes || "Not completed"}</td>
                  <td>{row.efficiencyPercent ? <NumberValue value={row.efficiencyPercent} suffix="%" /> : "Not completed"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

export function SettingsPage() {
  const { canAdmin } = useAuth();
  const [payload, setPayload] = useState(null);
  const [days, setDays] = useState(90);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fleetApi.settings()
      .then((result) => {
        setPayload(result);
        setDays(result.settings.gpsRetentionDays);
      })
      .catch((requestError) => setError(readableError(requestError)));
  }, []);

  async function save(event) {
    event.preventDefault();
    try {
      const settings = await fleetApi.updateSettings({ gpsRetentionDays: Number(days) });
      setPayload((current) => ({ ...current, settings }));
      setNotice({ message: "Data retention setting updated." });
    } catch (requestError) {
      setNotice({ type: "error", message: readableError(requestError) });
    }
  }

  if (error) return <ErrorBlock message={error} />;
  if (!payload) return <LoadingBlock label="Loading organization settings..." />;

  return (
    <>
      <PageTitle eyebrow="Organization settings" title="Privacy-aware tracking controls" description="GPS telemetry remains scoped to authenticated roles and retention is an admin decision." />
      <Notice notice={notice} />
      <div className="settings-grid">
        <Panel title="Organization">
          <dl className="definition-list">
            <div><dt>Company</dt><dd>{payload.organization.name}</dd></div>
            <div><dt>Your role</dt><dd>{payload.role}</dd></div>
            <div><dt>Detailed GPS retention</dt><dd>{payload.settings.gpsRetentionDays} days</dd></div>
          </dl>
        </Panel>
        <Panel title="Data retention">
          <form className="form-grid" onSubmit={save}>
            <label>
              <span>Keep detailed GPS points for days</span>
              <input type="number" min="7" max="730" value={days} disabled={!canAdmin} onChange={(event) => setDays(event.target.value)} />
            </label>
            {canAdmin ? <button className="button">Save retention</button> : <p className="muted">Only owners and admins can change retention.</p>}
          </form>
        </Panel>
        <Panel title="Responsible use" className="span-all">
          <div className="responsibility">
            <ShieldCheck />
            <p>
              Use location tracking for legitimate fleet operations, communicate policy to affected people, and keep access limited to roles
              that need operational visibility or reports.
            </p>
          </div>
        </Panel>
      </div>
    </>
  );
}

function ReportChart({ title, children }) {
  return (
    <Panel title={title} className="chart-panel">
      <ResponsiveContainer width="100%" height={250}>{children}</ResponsiveContainer>
    </Panel>
  );
}

function cleanReportFilters(filters) {
  return Object.fromEntries(
    Object.entries(filters)
      .filter(([, value]) => value)
      .map(([key, value]) => [key, key.endsWith("Date") ? new Date(`${value}T12:00:00`).toISOString() : value])
  );
}

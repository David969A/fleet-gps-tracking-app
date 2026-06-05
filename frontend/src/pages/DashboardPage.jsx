import {
  AlertTriangle,
  CircleDollarSign,
  ClipboardList,
  FileText,
  Fuel,
  Gauge,
  MapPinned,
  Radio,
  Route,
  ShieldAlert,
  Truck,
  Wrench
} from "lucide-react";
import { useEffect, useState } from "react";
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
import { Link } from "react-router-dom";
import {
  DateValue,
  ErrorBlock,
  LoadingBlock,
  MetricCard,
  Money,
  NumberValue,
  PageTitle,
  Panel,
  StatusBadge
} from "../components/ui.jsx";
import { fleetApi, readableError } from "../services/api.js";

export function DashboardPage() {
  const [summary, setSummary] = useState(null);
  const [safety, setSafety] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([fleetApi.dashboard(), fleetApi.safetyOverview()])
      .then(([dashboardSummary, safetyOverview]) => {
        setSummary(dashboardSummary);
        setSafety(safetyOverview);
      })
      .catch((requestError) => setError(readableError(requestError)));
  }, []);

  if (error) {
    return <ErrorBlock message={error} />;
  }

  if (!summary) {
    return <LoadingBlock label="Calculating fleet KPIs..." />;
  }

  const { kpis, charts, economicKpis } = summary;

  return (
    <>
      <PageTitle
        eyebrow="Dashboard overview"
        title="Fleet control and economic pulse"
        description="A management view of live status, dispatch activity, fuel and service expenses."
        actions={
          <Link className="button" to="/app/map">
            <MapPinned size={17} />
            Open live map
          </Link>
        }
      />
      <div className="metric-grid">
        <MetricCard title="Total vehicles" value={kpis.totalVehicles} icon={Truck} />
        <MetricCard title="Active vehicles" value={kpis.activeVehicles} icon={Radio} tone="good" />
        <MetricCard title="Currently moving" value={kpis.movingVehicles} icon={Gauge} tone="accent" />
        <MetricCard title="Offline" value={kpis.offlineVehicles} icon={AlertTriangle} tone="warn" />
        <MetricCard title="Open alerts" value={kpis.openAlerts} icon={AlertTriangle} tone="risk" />
        <MetricCard title="Distance in period" value={<NumberValue value={kpis.totalDistanceKm} suffix=" km" />} icon={MapPinned} />
        <MetricCard title="Fuel spending" value={<Money value={kpis.totalFuelCost} />} icon={Fuel} tone="cost" />
        <MetricCard title="Maintenance spend" value={<Money value={kpis.totalMaintenanceCost} />} icon={Wrench} tone="cost" />
      </div>
      <div className="metric-grid economics">
        <MetricCard
          title="Estimated cost per km"
          value={<Money value={economicKpis.estimatedCostPerKm} />}
          detail="Fuel plus completed maintenance"
          icon={CircleDollarSign}
          tone="cost"
        />
        <MetricCard
          title="Most expensive vehicle"
          value={economicKpis.mostExpensiveVehicle?.licensePlate || "No cost data"}
          detail={
            economicKpis.mostExpensiveVehicle ? (
              <Money value={economicKpis.mostExpensiveVehicle.operatingCost} />
            ) : null
          }
          icon={Truck}
        />
        <MetricCard title="Fuel trend points" value={economicKpis.fuelCostTrend.length} detail="Selected report period" icon={Fuel} />
        <MetricCard title="Service expenses" value={<Money value={economicKpis.maintenanceExpenses} />} icon={Wrench} />
      </div>
      {summary.financial ? (
        <Panel
          title="Financial performance this month"
          action={<Link className="button quiet" to="/app/financials"><CircleDollarSign size={17} /> Financial analytics</Link>}
        >
          <div className="metric-grid financial-dashboard">
            <MetricCard title="Fleet operating cost" value={<Money value={summary.financial.totalFleetCost} />} icon={CircleDollarSign} tone="cost" />
            <MetricCard title="Cost per km" value={<Money value={summary.financial.costPerKm} />} icon={Gauge} tone="good" />
            <MetricCard title="Monthly cost change" value={<NumberValue value={summary.financial.expenseChangePercent} suffix="%" />} icon={AlertTriangle} tone={summary.financial.expenseChangePercent > 0 ? "warn" : "good"} />
            <MetricCard title="Largest cost center" value={summary.financial.largestCostCategory?.category || "No data"} detail={summary.financial.largestCostCategory ? <Money value={summary.financial.largestCostCategory.amount} /> : null} icon={Fuel} />
          </div>
          <div className="quick-rows">
            {summary.financial.topCostliestVehicles.map((row) => (
              <article key={row.vehicleId}>
                <div>
                  <strong>{row.licensePlate}</strong>
                  <span><Money value={row.totalExpense} /> / <Money value={row.costPerKm} /> per km</span>
                </div>
                <StatusBadge value={row.financialStatus} />
              </article>
            ))}
          </div>
        </Panel>
      ) : null}
      {summary.documents ? (
        <Panel
          title="Upcoming expirations"
          action={<Link className="button quiet" to="/app/documents"><FileText size={17} /> Fleet documents</Link>}
        >
          <div className="metric-grid">
            <MetricCard title="Expiring soon" value={summary.documents.expiringSoon} icon={FileText} tone="warn" />
            <MetricCard title="Expired documents" value={summary.documents.expiredDocuments} icon={FileText} tone="risk" />
            <MetricCard title="Vehicles with issues" value={summary.documents.vehiclesWithComplianceIssues} icon={FileText} tone="cost" />
          </div>
          <div className="quick-rows">
            {summary.documents.upcoming.length ? summary.documents.upcoming.map((document) => (
              <article key={document.id}>
                <div>
                  <strong>{document.vehicle.licensePlate}</strong>
                  <span>{document.title} due <DateValue value={document.expirationDate} withTime={false} /></span>
                </div>
                <StatusBadge value={document.status} />
              </article>
            )) : <p className="muted">No upcoming document risks.</p>}
          </div>
        </Panel>
      ) : null}
      {safety ? (
        <Panel
          title="Driver safety snapshot"
          action={
            <Link className="button quiet" to="/app/safety">
              <ShieldAlert size={17} />
              Open safety analytics
            </Link>
          }
        >
          <div className="metric-grid safety-dashboard">
            <MetricCard
              title="Fleet safety score"
              value={<NumberValue value={safety.metrics.averageFleetSafetyScore} />}
              detail="Driver behavior average"
              icon={ShieldAlert}
              tone={safety.metrics.averageFleetSafetyScore >= 85 ? "good" : "warn"}
            />
            <MetricCard
              title="Riskiest driver"
              value={safety.metrics.riskiestDriver?.driverName || "No driver"}
              detail={safety.metrics.riskiestDriver ? `Score ${safety.metrics.riskiestDriver.score}` : "No events"}
              icon={AlertTriangle}
              tone="risk"
            />
            <MetricCard
              title="Harsh braking"
              value={safety.metrics.totalHarshBrakingEvents}
              detail="Brake and tire wear signal"
              icon={AlertTriangle}
              tone="risk"
            />
            <MetricCard
              title="Preventable risk cost"
              value={<Money value={safety.metrics.estimatedPreventableRiskCost} />}
              detail="Demo estimate"
              icon={CircleDollarSign}
              tone="cost"
            />
          </div>
        </Panel>
      ) : null}
      {summary.dispatch ? (
        <Panel
          title="Dispatch operations today"
          action={
            <div className="page-actions">
              <Link className="button quiet" to="/app/jobs"><ClipboardList size={17} /> Jobs</Link>
              <Link className="button quiet" to="/app/routes"><Route size={17} /> Routes</Link>
            </div>
          }
        >
          <div className="metric-grid dispatch-dashboard">
            <MetricCard title="Today's planned routes" value={summary.dispatch.todayRoutes.length} icon={Route} tone="accent" />
            <MetricCard title="Pending jobs" value={summary.dispatch.pendingJobs} icon={ClipboardList} tone="warn" />
            <MetricCard title="Completed jobs today" value={summary.dispatch.completedJobsToday} icon={ClipboardList} tone="good" />
            <MetricCard title="Delayed or failed jobs" value={summary.dispatch.delayedOrFailedJobs} icon={AlertTriangle} tone="risk" />
            <MetricCard title="Route completion rate" value={<NumberValue value={summary.dispatch.routeCompletionRate} suffix="%" />} icon={Gauge} tone="good" />
          </div>
          <div className="quick-rows dispatch-route-rows">
            {summary.dispatch.todayRoutes.map((route) => (
              <article key={route.id}>
                <div>
                  <strong>{route.title}</strong>
                  <span>{route.vehicle.licensePlate} / {route.driver?.name || "Unassigned"} / {route.stops.length} stops</span>
                </div>
                <StatusBadge value={route.status} />
              </article>
            ))}
          </div>
        </Panel>
      ) : null}
      <div className="dashboard-grid charts">
        <ChartPanel title="Distance traveled by vehicle">
          <BarChart data={charts.distanceByVehicle}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="distanceKm" fill="#167c66" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ChartPanel>
        <ChartPanel title="Fuel expenses over time">
          <LineChart data={charts.fuelCostTrend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Line type="monotone" dataKey="value" stroke="#d04b38" strokeWidth={3} />
          </LineChart>
        </ChartPanel>
        <ChartPanel title="Maintenance costs over time">
          <BarChart data={charts.maintenanceCostTrend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="value" fill="#e2a72f" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ChartPanel>
        <ChartPanel title="Alerts by type">
          <BarChart data={charts.alertsByType}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="type" tickFormatter={(value) => value.replaceAll("_", " ")} />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="count" fill="#3556b8" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ChartPanel>
      </div>
      <div className="dashboard-grid quick-grid">
        <Panel title="Recent alerts">
          <QuickRows
            rows={summary.recentAlerts}
            empty="No open alerts."
            render={(alert) => (
              <>
                <div>
                  <strong>{alert.vehicle?.licensePlate || "Fleet"}</strong>
                  <span>{alert.message}</span>
                </div>
                <StatusBadge value={alert.severity} />
              </>
            )}
          />
        </Panel>
        <Panel title="Upcoming maintenance">
          <QuickRows
            rows={summary.upcomingMaintenance}
            empty="No pending service tasks."
            render={(record) => (
              <>
                <div>
                  <strong>{record.title}</strong>
                  <span>{record.vehicle.licensePlate} due <DateValue value={record.dueDate} withTime={false} /></span>
                </div>
                <Money value={record.cost} />
              </>
            )}
          />
        </Panel>
        <Panel title="Recently completed trips">
          <QuickRows
            rows={summary.recentTrips}
            empty="No trips in history."
            render={(trip) => (
              <>
                <div>
                  <strong>{trip.vehicle.licensePlate}</strong>
                  <span>{trip.startLabel} to {trip.endLabel}</span>
                </div>
                <NumberValue value={trip.distanceKm} suffix=" km" />
              </>
            )}
          />
        </Panel>
        <Panel title="Vehicles with abnormal status">
          <QuickRows
            rows={summary.abnormalVehicles}
            empty="All vehicles are reporting normally."
            render={(vehicle) => (
              <>
                <div>
                  <strong>{vehicle.licensePlate}</strong>
                  <span>{vehicle.name}</span>
                </div>
                <StatusBadge value={vehicle.status} />
              </>
            )}
          />
        </Panel>
      </div>
    </>
  );
}

function ChartPanel({ title, children }) {
  return (
    <Panel title={title} className="chart-panel">
      <ResponsiveContainer width="100%" height={250}>
        {children}
      </ResponsiveContainer>
    </Panel>
  );
}

function QuickRows({ rows, render, empty }) {
  if (!rows.length) {
    return <p className="muted">{empty}</p>;
  }

  return (
    <div className="quick-rows">
      {rows.map((row) => (
        <article key={row.id}>{render(row)}</article>
      ))}
    </div>
  );
}

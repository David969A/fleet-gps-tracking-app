import { Download, Plus, Trash2 } from "lucide-react";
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
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  MetricCard,
  Money,
  Notice,
  NumberValue,
  PageTitle,
  Panel,
  StatusBadge,
  label
} from "../components/ui.jsx";
import { api, fleetApi, readableError } from "../services/api.js";

const categories = ["FUEL", "MAINTENANCE", "INSURANCE", "LEASING", "TAX", "TOLL", "PARKING", "OTHER"];

const defaultExpense = {
  vehicleId: "",
  category: "INSURANCE",
  amount: 100,
  expenseDate: new Date().toISOString().slice(0, 10),
  description: ""
};

export function FinancialsPage() {
  const { canWrite } = useAuth();
  const [overview, setOverview] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [filters, setFilters] = useState({ startDate: "", endDate: "", vehicleId: "", category: "" });
  const [form, setForm] = useState(defaultExpense);
  const [editingId, setEditingId] = useState("");
  const [notice, setNotice] = useState(null);
  const [state, setState] = useState({ loading: true, error: "" });

  const params = cleanFinancialFilters(filters);
  const refresh = useCallback(() => {
    setState({ loading: true, error: "" });
    Promise.all([fleetApi.financialOverview(params), fleetApi.expenses(params)])
      .then(([financialData, expenseRows]) => {
        setOverview(financialData);
        setExpenses(expenseRows);
      })
      .catch((error) => setState({ loading: false, error: readableError(error) }))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, [filters.startDate, filters.endDate, filters.vehicleId, filters.category]);

  useEffect(() => {
    fleetApi.vehicles().then(setVehicles).catch(() => setVehicles([]));
  }, []);

  useEffect(() => refresh(), [refresh]);

  async function submit(event) {
    event.preventDefault();
    const payload = {
      vehicleId: form.vehicleId || null,
      category: form.category,
      amount: Number(form.amount),
      expenseDate: dateInputToIso(form.expenseDate),
      description: form.description || null
    };

    try {
      if (editingId) await fleetApi.updateExpense(editingId, payload);
      else await fleetApi.createExpense(payload);
      setNotice({ message: editingId ? "Expense updated." : "Expense added." });
      setEditingId("");
      setForm(defaultExpense);
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  function editExpense(expense) {
    setEditingId(expense.id);
    setForm({
      vehicleId: expense.vehicleId || "",
      category: expense.category,
      amount: expense.amount,
      expenseDate: new Date(expense.expenseDate).toISOString().slice(0, 10),
      description: expense.description || ""
    });
  }

  async function deleteExpense(id) {
    try {
      await fleetApi.deleteExpense(id);
      setNotice({ message: "Expense deleted." });
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  async function exportCsv(kind) {
    try {
      const response = await api.get(`/financials/${kind}/export.csv`, {
        params,
        responseType: "blob"
      });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = kind === "vehicles" ? "fleet-financial-summary.csv" : "fleet-expenses.csv";
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice({ message: "Financial CSV exported." });
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Fleet Cost Centers, Profitability & Financial Performance"
        title="Financial analytics"
        description="Measure operating cost, cost per kilometer, cost per trip, optional revenue, and profitability by vehicle."
        actions={
          <div className="page-actions">
            <button className="button quiet" onClick={() => exportCsv("expenses")}><Download size={16} /> Expenses CSV</button>
            <button className="button" onClick={() => exportCsv("vehicles")}><Download size={16} /> Vehicle CSV</button>
          </div>
        }
      />
      <Notice notice={notice} />
      <Panel title="Financial filters">
        <div className="toolbar report-filters">
          <input type="date" value={filters.startDate} onChange={(event) => setFilters({ ...filters, startDate: event.target.value })} />
          <input type="date" value={filters.endDate} onChange={(event) => setFilters({ ...filters, endDate: event.target.value })} />
          <select value={filters.vehicleId} onChange={(event) => setFilters({ ...filters, vehicleId: event.target.value })}>
            <option value="">All vehicles</option>
            {vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.licensePlate}</option>)}
          </select>
          <select value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value })}>
            <option value="">All categories</option>
            {categories.map((category) => <option value={category} key={category}>{label(category)}</option>)}
          </select>
        </div>
      </Panel>
      {state.error ? <ErrorBlock message={state.error} /> : null}
      {state.loading || !overview ? (
        <LoadingBlock label="Calculating financial performance..." />
      ) : (
        <FinancialBody
          canWrite={canWrite}
          overview={overview}
          expenses={expenses}
          vehicles={vehicles}
          form={form}
          setForm={setForm}
          editingId={editingId}
          setEditingId={setEditingId}
          submit={submit}
          editExpense={editExpense}
          deleteExpense={deleteExpense}
        />
      )}
    </>
  );
}

function FinancialBody({ canWrite, overview, expenses, vehicles, form, setForm, editingId, setEditingId, submit, editExpense, deleteExpense }) {
  const { metrics, charts, vehicleRows, highCostAlerts, expenseRows, insights, formula } = overview;

  return (
    <>
      <div className="metric-grid financial-metrics">
        <MetricCard title="Total fleet cost" value={<Money value={metrics.totalFleetCost} />} tone="cost" />
        <MetricCard title="Fuel cost" value={<Money value={metrics.fuelCost} />} />
        <MetricCard title="Maintenance cost" value={<Money value={metrics.maintenanceCost} />} tone="warn" />
        <MetricCard title="Cost per km" value={<Money value={metrics.averageCostPerKm} />} tone="good" />
        <MetricCard title="Most expensive vehicle" value={metrics.mostExpensiveVehicle?.licensePlate || "No data"} detail={metrics.mostExpensiveVehicle ? <Money value={metrics.mostExpensiveVehicle.totalExpense} /> : null} tone="risk" />
        <MetricCard title="Cost-efficient vehicle" value={metrics.mostCostEfficientVehicle?.licensePlate || "No data"} detail={metrics.mostCostEfficientVehicle ? <Money value={metrics.mostCostEfficientVehicle.costPerKm} /> : null} tone="good" />
        <MetricCard title="Revenue" value={<Money value={metrics.totalRevenue} />} detail="Estimated or actual" tone="accent" />
        <MetricCard title="Profit / loss" value={<Money value={metrics.profit} />} tone={metrics.profit >= 0 ? "good" : "risk"} detail={`${metrics.expenseChangePercent}% cost change`} />
      </div>
      <Panel title="Economic insights">
        <div className="interpretation">
          {insights.map((insight) => <p key={insight}>{insight}</p>)}
          <p>{formula.costPerKm}. {formula.costPerTrip}. {formula.profit}.</p>
        </div>
      </Panel>
      <div className="dashboard-grid charts">
        <FinancialChart title="Expenses by category">
          <BarChart data={charts.expensesByCategory}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="category" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="amount" fill="#d04b38" radius={[5, 5, 0, 0]} />
          </BarChart>
        </FinancialChart>
        <FinancialChart title="Cost evolution over time">
          <LineChart data={charts.costTrend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Line dataKey="cost" stroke="#d04b38" strokeWidth={3} type="monotone" />
          </LineChart>
        </FinancialChart>
        <FinancialChart title="Cost per vehicle">
          <BarChart data={charts.costPerVehicle}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="totalExpense" fill="#3556b8" radius={[5, 5, 0, 0]} />
          </BarChart>
        </FinancialChart>
        <FinancialChart title="Cost per km by vehicle">
          <BarChart data={charts.costPerKmByVehicle}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="costPerKm" fill="#e2a72f" radius={[5, 5, 0, 0]} />
          </BarChart>
        </FinancialChart>
        <FinancialChart title="Revenue vs costs">
          <ComposedChart data={charts.revenueVsCost}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Bar dataKey="totalExpense" fill="#d04b38" radius={[5, 5, 0, 0]} />
            <Bar dataKey="revenue" fill="#167c66" radius={[5, 5, 0, 0]} />
            <Line dataKey="profit" stroke="#3556b8" strokeWidth={3} type="monotone" />
          </ComposedChart>
        </FinancialChart>
      </div>
      <div className="management-grid">
        <Panel title="Vehicle financial ranking" className="wide-panel">
          <FinancialVehicleTable rows={vehicleRows} />
        </Panel>
        <Panel title="High-cost alerts">
          <CompactAlerts rows={highCostAlerts} />
        </Panel>
        <Panel title="Expense history" className="wide-panel">
          <ExpenseTable rows={expenseRows.length ? expenseRows : expenses} canWrite={canWrite} editExpense={editExpense} deleteExpense={deleteExpense} />
        </Panel>
        {canWrite ? (
          <Panel title={editingId ? "Edit expense" : "Add expense"}>
            <form className="form-grid" onSubmit={submit}>
              <label>
                <span>Vehicle</span>
                <select value={form.vehicleId} onChange={(event) => setForm({ ...form, vehicleId: event.target.value })}>
                  <option value="">Fleet-wide expense</option>
                  {vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.licensePlate} / {vehicle.name}</option>)}
                </select>
              </label>
              <label>
                <span>Category</span>
                <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                  {categories.map((category) => <option value={category} key={category}>{label(category)}</option>)}
                </select>
              </label>
              <label>
                <span>Amount</span>
                <input type="number" min="0" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} required />
              </label>
              <label>
                <span>Date</span>
                <input type="date" value={form.expenseDate} onChange={(event) => setForm({ ...form, expenseDate: event.target.value })} required />
              </label>
              <label className="span-all">
                <span>Description</span>
                <textarea rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
              </label>
              <div className="form-actions">
                <button className="button"><Plus size={16} /> {editingId ? "Save expense" : "Add expense"}</button>
                {editingId ? <button type="button" className="button quiet" onClick={() => { setEditingId(""); setForm(defaultExpense); }}>Cancel</button> : null}
              </div>
            </form>
          </Panel>
        ) : null}
      </div>
    </>
  );
}

function FinancialChart({ title, children }) {
  return (
    <Panel title={title} className="chart-panel">
      <ResponsiveContainer width="100%" height={250}>{children}</ResponsiveContainer>
    </Panel>
  );
}

function FinancialVehicleTable({ rows }) {
  if (!rows.length) return <EmptyBlock message="No financial vehicle data for this period." />;

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Vehicle</th>
            <th>Total cost</th>
            <th>Fuel</th>
            <th>Maintenance</th>
            <th>Other</th>
            <th>Distance</th>
            <th>Cost / km</th>
            <th>Cost / trip</th>
            <th>Revenue</th>
            <th>Profit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.vehicleId}>
              <td><strong>{row.licensePlate}</strong><br /><span className="muted">{row.driverName}</span></td>
              <td><Money value={row.totalExpense} /></td>
              <td><Money value={row.fuelExpense} /></td>
              <td><Money value={row.maintenanceExpense} /></td>
              <td><Money value={row.otherExpense} /></td>
              <td><NumberValue value={row.distanceKm} suffix=" km" /></td>
              <td><Money value={row.costPerKm} /></td>
              <td><Money value={row.costPerTrip} /></td>
              <td><Money value={row.revenue} /></td>
              <td><Money value={row.profit} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CompactAlerts({ rows }) {
  if (!rows.length) return <EmptyBlock message="No high-cost financial alerts in this period." />;

  return (
    <div className="quick-rows">
      {rows.map((row) => (
        <article key={row.vehicleId}>
          <div>
            <strong>{row.licensePlate}</strong>
            <span><Money value={row.totalExpense} /> / <Money value={row.costPerKm} /> per km</span>
          </div>
          <StatusBadge value={row.highCostLowUtilization ? "UNDERUSED" : row.financialStatus} />
        </article>
      ))}
    </div>
  );
}

function ExpenseTable({ rows, canWrite, editExpense, deleteExpense }) {
  if (!rows.length) return <EmptyBlock message="No expenses in this period." />;

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Vehicle</th>
            <th>Category</th>
            <th>Amount</th>
            <th>Description</th>
            <th>Source</th>
            {canWrite ? <th></th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((expense) => (
            <tr key={expense.id}>
              <td><DateValue value={expense.expenseDate} withTime={false} /></td>
              <td>{expense.vehicle?.licensePlate || "Fleet"}</td>
              <td><StatusBadge value={expense.category} /></td>
              <td><Money value={expense.amount} /></td>
              <td>{expense.description || "No description"}</td>
              <td>{expense.source || "Expense"}</td>
              {canWrite ? (
                <td>
                  {!expense.source || expense.source === "Expense" ? (
                    <div className="table-actions">
                      <button className="button compact quiet" onClick={() => editExpense(expense)}>Edit</button>
                      <button className="icon-button" title="Delete expense" onClick={() => deleteExpense(expense.id)}><Trash2 size={16} /></button>
                    </div>
                  ) : null}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function cleanFinancialFilters(filters) {
  return Object.fromEntries(
    Object.entries(filters)
      .filter(([, value]) => value)
      .map(([key, value]) => [key, key.endsWith("Date") ? new Date(`${value}T12:00:00`).toISOString() : value])
  );
}

function dateInputToIso(value) {
  return new Date(`${value}T12:00:00`).toISOString();
}

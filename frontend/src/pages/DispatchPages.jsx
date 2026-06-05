import { CheckCircle, MapPinned, Play, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer } from "react-leaflet";
import { Link, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import { useAuth } from "../auth/AuthContext.jsx";
import {
  DateValue,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  Notice,
  NumberValue,
  PageTitle,
  Panel,
  StatusBadge,
  compactRoute
} from "../components/ui.jsx";
import { fleetApi, readableError, tokenKey } from "../services/api.js";

const defaultJob = {
  title: "",
  description: "",
  customerName: "",
  customerPhone: "",
  address: "",
  latitude: 44.4268,
  longitude: 26.1025,
  scheduledDate: asDateInput(new Date()),
  scheduledTimeStart: "09:00",
  scheduledTimeEnd: "17:00",
  priority: "NORMAL",
  status: "PENDING"
};

const defaultRoute = {
  title: "",
  vehicleId: "",
  driverId: "",
  plannedDate: asDateInput(new Date()),
  jobIds: [],
  optimize: true
};

export function JobsPage() {
  const { canWrite } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [filters, setFilters] = useState({ status: "", priority: "", date: "" });
  const [form, setForm] = useState(defaultJob);
  const [editingId, setEditingId] = useState("");
  const [notice, setNotice] = useState(null);
  const [state, setState] = useState({ loading: true, error: "" });

  const refresh = useCallback(() => {
    setState({ loading: true, error: "" });
    fleetApi
      .jobs(cleanFilters(filters))
      .then(setJobs)
      .catch((error) => setState({ loading: false, error: readableError(error) }))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, [filters]);

  useEffect(() => refresh(), [refresh]);

  async function submit(event) {
    event.preventDefault();
    const payload = jobPayload(form);

    try {
      if (editingId) await fleetApi.updateJob(editingId, payload);
      else await fleetApi.createJob(payload);
      setNotice({ message: editingId ? "Dispatch job updated." : "Dispatch job created." });
      setEditingId("");
      setForm(defaultJob);
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  async function remove(id) {
    try {
      await fleetApi.deleteJob(id);
      setNotice({ message: "Dispatch job deleted." });
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  async function complete(id) {
    try {
      await fleetApi.completeJob(id);
      setNotice({ message: "Job marked as completed." });
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  function edit(job) {
    setEditingId(job.id);
    setForm({
      ...defaultJob,
      ...job,
      description: job.description || "",
      customerName: job.customerName || "",
      customerPhone: job.customerPhone || "",
      scheduledDate: asDateInput(job.scheduledDate),
      scheduledTimeStart: asTimeInput(job.scheduledTimeStart),
      scheduledTimeEnd: asTimeInput(job.scheduledTimeEnd)
    });
  }

  return (
    <>
      <PageTitle
        eyebrow="Delivery jobs"
        title="Dispatch jobs and service tasks"
        description="Create delivery or field-service work, schedule customer windows, and attach jobs to planned routes."
      />
      <Notice notice={notice} />
      <div className="management-grid">
        <Panel title="Jobs" className="wide-panel">
          <div className="toolbar">
            <select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
              <option value="">All statuses</option>
              {["PENDING", "ASSIGNED", "IN_PROGRESS", "COMPLETED", "FAILED", "CANCELED"].map((status) => <option key={status}>{status}</option>)}
            </select>
            <select value={filters.priority} onChange={(event) => setFilters({ ...filters, priority: event.target.value })}>
              <option value="">All priorities</option>
              {["LOW", "NORMAL", "HIGH", "URGENT"].map((priority) => <option key={priority}>{priority}</option>)}
            </select>
            <input type="date" value={filters.date} onChange={(event) => setFilters({ ...filters, date: event.target.value })} />
          </div>
          {state.error ? <ErrorBlock message={state.error} /> : null}
          {state.loading ? (
            <LoadingBlock label="Loading dispatch jobs..." />
          ) : (
            <DataTable
              rows={jobs}
              empty="No dispatch jobs for this filter."
              columns={[
                ["Job", (job) => <strong>{job.title}</strong>],
                ["Customer", (job) => job.customerName || "Not set"],
                ["Address", (job) => job.address],
                ["Scheduled", (job) => <DateValue value={job.scheduledDate} withTime={false} />],
                ["Priority", (job) => <StatusBadge value={job.priority} />],
                ["Status", (job) => <StatusBadge value={job.status} />],
                ["Route", (job) => routeLabel(job)],
                ...(canWrite ? [["", (job) => <JobActions job={job} edit={() => edit(job)} complete={() => complete(job.id)} remove={() => remove(job.id)} />]] : [])
              ]}
            />
          )}
        </Panel>
        {canWrite ? (
          <Panel title={editingId ? "Edit job" : "Create job"}>
            <form className="form-grid" onSubmit={submit}>
              <TextInput label="Title" value={form.title} onChange={(title) => setForm({ ...form, title })} required />
              <TextInput label="Customer" value={form.customerName} onChange={(customerName) => setForm({ ...form, customerName })} />
              <TextInput label="Customer phone" value={form.customerPhone} onChange={(customerPhone) => setForm({ ...form, customerPhone })} />
              <TextInput label="Address" value={form.address} onChange={(address) => setForm({ ...form, address })} required />
              <NumberInput label="Latitude" step="0.0001" value={form.latitude} onChange={(latitude) => setForm({ ...form, latitude })} />
              <NumberInput label="Longitude" step="0.0001" value={form.longitude} onChange={(longitude) => setForm({ ...form, longitude })} />
              <TextInput label="Scheduled date" type="date" value={form.scheduledDate} onChange={(scheduledDate) => setForm({ ...form, scheduledDate })} required />
              <TextInput label="Window start" type="time" value={form.scheduledTimeStart} onChange={(scheduledTimeStart) => setForm({ ...form, scheduledTimeStart })} />
              <TextInput label="Window end" type="time" value={form.scheduledTimeEnd} onChange={(scheduledTimeEnd) => setForm({ ...form, scheduledTimeEnd })} />
              <SelectInput label="Priority" value={form.priority} values={["LOW", "NORMAL", "HIGH", "URGENT"]} onChange={(priority) => setForm({ ...form, priority })} />
              <SelectInput label="Status" value={form.status} values={["PENDING", "ASSIGNED", "IN_PROGRESS", "COMPLETED", "FAILED", "CANCELED"]} onChange={(status) => setForm({ ...form, status })} />
              <TextArea label="Description" value={form.description} onChange={(description) => setForm({ ...form, description })} />
              <div className="form-actions">
                <button className="button"><Plus size={16} /> {editingId ? "Save job" : "Create job"}</button>
                {editingId ? <button type="button" className="button quiet" onClick={() => { setEditingId(""); setForm(defaultJob); }}>Cancel</button> : null}
              </div>
            </form>
          </Panel>
        ) : null}
      </div>
    </>
  );
}

export function RoutesPage() {
  const { canWrite } = useAuth();
  const [routes, setRoutes] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [filters, setFilters] = useState({ status: "", vehicleId: "", driverId: "", date: "" });
  const [form, setForm] = useState(defaultRoute);
  const [notice, setNotice] = useState(null);
  const [state, setState] = useState({ loading: true, error: "" });

  const refresh = useCallback(() => {
    setState({ loading: true, error: "" });
    Promise.all([
      fleetApi.plannedRoutes(cleanFilters(filters)),
      fleetApi.vehicles(),
      fleetApi.drivers(),
      fleetApi.jobs({ status: "PENDING" })
    ])
      .then(([routeRows, vehicleRows, driverRows, jobRows]) => {
        setRoutes(routeRows);
        setVehicles(vehicleRows);
        setDrivers(driverRows);
        setJobs(jobRows);
        setForm((current) => ({
          ...current,
          vehicleId: current.vehicleId || vehicleRows[0]?.id || "",
          driverId: current.driverId || driverRows[0]?.id || ""
        }));
      })
      .catch((error) => setState({ loading: false, error: readableError(error) }))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, [filters]);

  useEffect(() => refresh(), [refresh]);

  async function submit(event) {
    event.preventDefault();

    try {
      await fleetApi.createPlannedRoute({
        title: form.title,
        vehicleId: form.vehicleId,
        driverId: form.driverId || null,
        plannedDate: dateInputToIso(form.plannedDate),
        jobIds: form.jobIds,
        optimize: form.optimize,
        status: "ASSIGNED"
      });
      setNotice({ message: "Planned route created." });
      setForm((current) => ({ ...defaultRoute, vehicleId: current.vehicleId, driverId: current.driverId }));
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  async function remove(id) {
    try {
      await fleetApi.deletePlannedRoute(id);
      setNotice({ message: "Planned route deleted." });
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Route planning"
        title="Planned routes and dispatch assignments"
        description="Build multi-stop routes from jobs, assign vehicles and drivers, and compare estimated performance with actual completion."
      />
      <Notice notice={notice} />
      <div className="management-grid">
        <Panel title="Routes" className="wide-panel">
          <div className="toolbar">
            <select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
              <option value="">All route statuses</option>
              {["DRAFT", "ASSIGNED", "ACTIVE", "COMPLETED"].map((status) => <option key={status}>{status}</option>)}
            </select>
            <select value={filters.vehicleId} onChange={(event) => setFilters({ ...filters, vehicleId: event.target.value })}>
              <option value="">All vehicles</option>
              {vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.licensePlate}</option>)}
            </select>
            <select value={filters.driverId} onChange={(event) => setFilters({ ...filters, driverId: event.target.value })}>
              <option value="">All drivers</option>
              {drivers.map((driver) => <option value={driver.id} key={driver.id}>{driver.name}</option>)}
            </select>
            <input type="date" value={filters.date} onChange={(event) => setFilters({ ...filters, date: event.target.value })} />
          </div>
          {state.error ? <ErrorBlock message={state.error} /> : null}
          {state.loading ? (
            <LoadingBlock label="Loading planned routes..." />
          ) : (
            <DataTable
              rows={routes}
              empty="No planned routes for this filter."
              columns={[
                ["Route", (route) => <Link className="row-link" to={`/app/routes/${route.id}`}>{route.title}</Link>],
                ["Vehicle", (route) => route.vehicle.licensePlate],
                ["Driver", (route) => route.driver?.name || "Unassigned"],
                ["Date", (route) => <DateValue value={route.plannedDate} withTime={false} />],
                ["Stops", (route) => route.stops.length],
                ["Estimate", (route) => <><NumberValue value={route.estimatedDistanceKm} suffix=" km" /> / {route.estimatedDurationMinutes} min</>],
                ["Status", (route) => <StatusBadge value={route.status} />],
                ...(canWrite ? [["", (route) => <button className="icon-button" title="Delete route" onClick={() => remove(route.id)}><Trash2 size={16} /></button>]] : [])
              ]}
            />
          )}
        </Panel>
        {canWrite ? (
          <Panel title="Create planned route">
            <form className="form-grid" onSubmit={submit}>
              <TextInput label="Route title" value={form.title} onChange={(title) => setForm({ ...form, title })} required />
              <SelectVehicle value={form.vehicleId} vehicles={vehicles} onChange={(vehicleId) => setForm({ ...form, vehicleId })} />
              <SelectDriver value={form.driverId} drivers={drivers} onChange={(driverId) => setForm({ ...form, driverId })} allowBlank />
              <TextInput label="Planned date" type="date" value={form.plannedDate} onChange={(plannedDate) => setForm({ ...form, plannedDate })} required />
              <label className="checkbox-line"><input type="checkbox" checked={form.optimize} onChange={(event) => setForm({ ...form, optimize: event.target.checked })} /> Optimize stop order</label>
              <div className="job-picker">
                <strong>Pending jobs</strong>
                {jobs.length ? jobs.map((job) => (
                  <label key={job.id} className="checkbox-line">
                    <input
                      type="checkbox"
                      checked={form.jobIds.includes(job.id)}
                      onChange={(event) => setForm({ ...form, jobIds: toggleValue(form.jobIds, job.id, event.target.checked) })}
                    />
                    {job.title}
                  </label>
                )) : <p className="muted">No pending jobs available.</p>}
              </div>
              <button className="button"><Plus size={16} /> Create route</button>
            </form>
          </Panel>
        ) : null}
      </div>
    </>
  );
}

export function RouteDetailPage() {
  const { canWrite } = useAuth();
  const { id } = useParams();
  const [route, setRoute] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    Promise.all([fleetApi.plannedRoute(id), fleetApi.jobs({ status: "PENDING" })])
      .then(([routeData, jobRows]) => {
        setRoute(routeData);
        setJobs(jobRows);
        setSelectedJobId((current) => current || jobRows[0]?.id || "");
      })
      .catch((requestError) => setError(readableError(requestError)));
  }, [id]);

  useEffect(() => refresh(), [refresh]);

  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL || window.location.origin, {
      auth: { token: localStorage.getItem(tokenKey) }
    });
    socket.on("route:progress", (payload) => {
      if (payload.routeId === id) {
        setNotice({ message: "Vehicle reached a planned stop." });
        refresh();
      }
    });
    socket.on("vehicle:location", ({ vehicle }) => {
      setRoute((current) => current && current.vehicleId === vehicle.id ? { ...current, vehicle: { ...current.vehicle, ...vehicle } } : current);
    });
    return () => socket.disconnect();
  }, [id, refresh]);

  async function action(labelText, runner) {
    try {
      setRoute(await runner());
      setNotice({ message: labelText });
      refresh();
    } catch (requestError) {
      setNotice({ type: "error", message: readableError(requestError) });
    }
  }

  if (error) return <ErrorBlock message={error} />;
  if (!route) return <LoadingBlock label="Loading planned route..." />;

  const routePoints = route.stops.map((stop) => ({ latitude: stop.latitude, longitude: stop.longitude }));

  return (
    <>
      <PageTitle
        eyebrow="Route detail"
        title={route.title}
        description={`${route.vehicle.licensePlate} / ${route.driver?.name || "Unassigned driver"} / ${route.stops.length} planned stops`}
        actions={<StatusBadge value={route.status} />}
      />
      <Notice notice={notice} />
      <div className="detail-grid route-detail-grid">
        <Panel title="Route overview">
          <dl className="definition-list">
            <div><dt>Planned date</dt><dd><DateValue value={route.plannedDate} withTime={false} /></dd></div>
            <div><dt>Vehicle</dt><dd>{route.vehicle.licensePlate}</dd></div>
            <div><dt>Driver</dt><dd>{route.driver?.name || "Unassigned"}</dd></div>
            <div><dt>Estimated distance</dt><dd><NumberValue value={route.estimatedDistanceKm} suffix=" km" /></dd></div>
            <div><dt>Estimated duration</dt><dd>{route.estimatedDurationMinutes} min</dd></div>
            <div><dt>Actual distance</dt><dd>{route.actualDistanceKm ? <NumberValue value={route.actualDistanceKm} suffix=" km" /> : "Not completed"}</dd></div>
            <div><dt>Actual duration</dt><dd>{route.actualDurationMinutes || "Not completed"} min</dd></div>
          </dl>
          {canWrite ? (
            <div className="route-actions">
              <button className="button quiet" onClick={() => action("Route started.", () => fleetApi.startPlannedRoute(route.id))}><Play size={16} /> Start</button>
              <button className="button" onClick={() => action("Route completed.", () => fleetApi.completePlannedRoute(route.id))}><CheckCircle size={16} /> Complete</button>
            </div>
          ) : null}
        </Panel>
        <Panel title="Route map" className="span-two map-card">
          <MapContainer center={routePoints[0] ? [routePoints[0].latitude, routePoints[0].longitude] : [44.4268, 26.1025]} zoom={12} className="small-map">
            <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            {routePoints.length > 1 ? <Polyline positions={compactRoute(routePoints)} pathOptions={{ color: "#167c66", weight: 4 }} /> : null}
            {route.stops.map((stop) => (
              <CircleMarker key={stop.id} center={[stop.latitude, stop.longitude]} radius={9} pathOptions={{ color: stopColor(stop.status), fillOpacity: 0.85 }}>
                <Popup>{stop.stopOrder}. {stop.address}</Popup>
              </CircleMarker>
            ))}
            {route.vehicle.currentLatitude && route.vehicle.currentLongitude ? (
              <CircleMarker center={[route.vehicle.currentLatitude, route.vehicle.currentLongitude]} radius={10} pathOptions={{ color: "#3556b8", fillOpacity: 0.9 }}>
                <Popup>{route.vehicle.licensePlate} current location</Popup>
              </CircleMarker>
            ) : null}
          </MapContainer>
        </Panel>
        <Panel title="Stops" className="span-all">
          {canWrite ? (
            <div className="toolbar">
              <select value={selectedJobId} onChange={(event) => setSelectedJobId(event.target.value)}>
                <option value="">Choose pending job</option>
                {jobs.map((job) => <option value={job.id} key={job.id}>{job.title}</option>)}
              </select>
              <button
                className="button quiet"
                disabled={!selectedJobId}
                onClick={() => action("Stop added.", () => fleetApi.addRouteStop(route.id, { dispatchJobId: selectedJobId }))}
              >
                <Plus size={16} /> Add job stop
              </button>
            </div>
          ) : null}
          <DataTable
            rows={route.stops}
            empty="This route has no stops."
            columns={[
              ["Order", (stop) => stop.stopOrder],
              ["Job", (stop) => stop.dispatchJob?.title || "Manual stop"],
              ["Address", (stop) => stop.address],
              ["Expected", (stop) => <DateValue value={stop.expectedArrivalTime} />],
              ["Actual", (stop) => <DateValue value={stop.actualArrivalTime} />],
              ["Status", (stop) => <StatusBadge value={stop.status} />],
              ...(canWrite ? [["Actions", (stop) => <StopActions route={route} stop={stop} action={action} />]] : [])
            ]}
          />
        </Panel>
      </div>
    </>
  );
}

function StopActions({ route, stop, action }) {
  return (
    <div className="table-actions">
      <button className="button compact quiet" onClick={() => action("Stop marked arrived.", () => fleetApi.updateRouteStop(route.id, stop.id, { status: "ARRIVED" }))}>Arrived</button>
      <button className="button compact" onClick={() => action("Stop completed.", () => fleetApi.updateRouteStop(route.id, stop.id, { status: "COMPLETED" }))}>Complete</button>
      <button className="icon-button" title="Remove stop" onClick={() => action("Stop removed.", () => fleetApi.deleteRouteStop(route.id, stop.id))}><Trash2 size={16} /></button>
    </div>
  );
}

function JobActions({ job, edit, complete, remove }) {
  return (
    <div className="table-actions">
      <button className="button compact quiet" onClick={edit}>Edit</button>
      {job.status !== "COMPLETED" ? <button className="button compact" onClick={complete}>Complete</button> : null}
      <button className="icon-button" title="Delete job" onClick={remove}><Trash2 size={16} /></button>
    </div>
  );
}

function DataTable({ rows, columns, empty }) {
  if (!rows.length) return <EmptyBlock message={empty} />;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{columns.map(([name], index) => <th key={`${name}-${index}`}>{name}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>{columns.map(([, render], index) => <td key={`${row.id}-${index}`}>{render(row)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TextInput({ label, value, onChange, type = "text", ...props }) {
  return <label><span>{label}</span><input type={type} value={value} onChange={(event) => onChange(event.target.value)} {...props} /></label>;
}

function NumberInput(props) {
  return <TextInput {...props} type="number" onChange={props.onChange} />;
}

function TextArea({ label, value, onChange }) {
  return <label><span>{label}</span><textarea rows="3" value={value} onChange={(event) => onChange(event.target.value)} /></label>;
}

function SelectInput({ label, value, values, onChange }) {
  return <label><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>{values.map((item) => <option key={item}>{item}</option>)}</select></label>;
}

function SelectVehicle({ value, vehicles, onChange }) {
  return <label><span>Vehicle</span><select value={value} onChange={(event) => onChange(event.target.value)}>{vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.licensePlate} / {vehicle.name}</option>)}</select></label>;
}

function SelectDriver({ value, drivers, onChange, allowBlank }) {
  return <label><span>Driver</span><select value={value} onChange={(event) => onChange(event.target.value)}>{allowBlank ? <option value="">Unassigned</option> : null}{drivers.map((driver) => <option value={driver.id} key={driver.id}>{driver.name}</option>)}</select></label>;
}

function routeLabel(job) {
  const route = job.routeStops?.[0]?.plannedRoute;
  return route ? <Link className="row-link" to={`/app/routes/${route.id}`}>{route.title}</Link> : "Unassigned";
}

function jobPayload(form) {
  return {
    title: form.title,
    description: form.description || null,
    customerName: form.customerName || null,
    customerPhone: form.customerPhone || null,
    address: form.address,
    latitude: Number(form.latitude),
    longitude: Number(form.longitude),
    scheduledDate: dateInputToIso(form.scheduledDate),
    scheduledTimeStart: form.scheduledTimeStart ? dateTimeInputToIso(form.scheduledDate, form.scheduledTimeStart) : null,
    scheduledTimeEnd: form.scheduledTimeEnd ? dateTimeInputToIso(form.scheduledDate, form.scheduledTimeEnd) : null,
    priority: form.priority,
    status: form.status
  };
}

function cleanFilters(filters) {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
}

function toggleValue(values, value, checked) {
  return checked ? [...values, value] : values.filter((item) => item !== value);
}

function dateInputToIso(value) {
  return new Date(`${value}T12:00:00`).toISOString();
}

function dateTimeInputToIso(date, time) {
  return new Date(`${date}T${time}:00`).toISOString();
}

function asDateInput(value) {
  if (!value) return "";
  return new Date(value).toISOString().slice(0, 10);
}

function asTimeInput(value) {
  if (!value) return "";
  return new Date(value).toTimeString().slice(0, 5);
}

function stopColor(status) {
  if (status === "COMPLETED") return "#167c66";
  if (status === "ARRIVED") return "#3556b8";
  if (status === "SKIPPED") return "#d04b38";
  return "#e2a72f";
}

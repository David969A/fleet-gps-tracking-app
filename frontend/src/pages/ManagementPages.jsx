import { Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Circle, MapContainer, Polyline, TileLayer } from "react-leaflet";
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
  RowLink,
  StatusBadge,
  compactRoute,
  label
} from "../components/ui.jsx";
import { fleetApi, readableError } from "../services/api.js";

const defaultVehicle = {
  name: "",
  licensePlate: "",
  brand: "",
  model: "",
  year: new Date().getFullYear(),
  vehicleType: "VAN",
  vin: "",
  fuelType: "DIESEL",
  averageConsumptionL100km: 8.5,
  status: "OFFLINE"
};

const defaultDriver = {
  name: "",
  phone: "",
  email: "",
  licenseNumber: "",
  assignedVehicleId: "",
  active: true,
  notes: ""
};

const defaultGeofence = {
  name: "",
  centerLatitude: 44.4268,
  centerLongitude: 26.1025,
  radiusMeters: 500,
  description: ""
};

export function VehiclesPage() {
  const { canWrite } = useAuth();
  const [vehicles, setVehicles] = useState([]);
  const [devices, setDevices] = useState([]);
  const [vehicleForm, setVehicleForm] = useState(defaultVehicle);
  const [deviceForm, setDeviceForm] = useState({ vehicleId: "", deviceCode: "", label: "" });
  const [editingId, setEditingId] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [state, setState] = useState({ loading: true, error: "" });
  const [notice, setNotice] = useState(null);

  const refresh = useCallback(() => {
    setState({ loading: true, error: "" });
    Promise.all([fleetApi.vehicles({ search, status }), fleetApi.devices()])
      .then(([vehicleRows, deviceRows]) => {
        setVehicles(vehicleRows);
        setDevices(deviceRows);
        setDeviceForm((form) => ({ ...form, vehicleId: form.vehicleId || vehicleRows[0]?.id || "" }));
      })
      .catch((error) => setState({ loading: false, error: readableError(error) }))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, [search, status]);

  useEffect(() => refresh(), [refresh]);

  async function submitVehicle(event) {
    event.preventDefault();
    setNotice(null);
    const payload = {
      ...vehicleForm,
      year: Number(vehicleForm.year),
      vin: vehicleForm.vin || null,
      averageConsumptionL100km: Number(vehicleForm.averageConsumptionL100km)
    };

    try {
      if (editingId) {
        await fleetApi.updateVehicle(editingId, payload);
      } else {
        await fleetApi.createVehicle(payload);
      }
      setVehicleForm(defaultVehicle);
      setEditingId("");
      setNotice({ message: editingId ? "Vehicle updated." : "Vehicle created." });
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  function editVehicle(vehicle) {
    setEditingId(vehicle.id);
    setVehicleForm({
      ...defaultVehicle,
      ...vehicle,
      vin: vehicle.vin || ""
    });
  }

  async function removeVehicle(id) {
    try {
      await fleetApi.deleteVehicle(id);
      setNotice({ message: "Vehicle deleted." });
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  async function submitDevice(event) {
    event.preventDefault();

    try {
      await fleetApi.createDevice({
        ...deviceForm,
        label: deviceForm.label || null
      });
      setNotice({ message: "Tracker device created with a generated device token." });
      setDeviceForm((form) => ({ ...form, deviceCode: "", label: "" }));
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  async function removeDevice(id) {
    try {
      await fleetApi.deleteDevice(id);
      setNotice({ message: "Tracker device deleted." });
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Vehicle management"
        title="Fleet assets and tracker devices"
        description="Manage the vehicles that drive telemetry, route history, service cost, and utilization reports."
      />
      <Notice notice={notice} />
      <div className="management-grid">
        <Panel title="Vehicles" className="wide-panel">
          <div className="toolbar">
            <input placeholder="Search plate, brand, name" value={search} onChange={(event) => setSearch(event.target.value)} />
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              {["MOVING", "IDLE", "OFFLINE", "MAINTENANCE"].map((value) => <option key={value}>{value}</option>)}
            </select>
          </div>
          {state.error ? <ErrorBlock message={state.error} /> : null}
          {state.loading ? <LoadingBlock /> : <VehiclesTable rows={vehicles} canWrite={canWrite} edit={editVehicle} remove={removeVehicle} />}
        </Panel>
        {canWrite ? (
          <Panel title={editingId ? "Edit vehicle" : "Add vehicle"}>
            <form className="form-grid" onSubmit={submitVehicle}>
              <TextInput label="Vehicle name" value={vehicleForm.name} onChange={(name) => setVehicleForm({ ...vehicleForm, name })} required />
              <TextInput label="License plate" value={vehicleForm.licensePlate} onChange={(licensePlate) => setVehicleForm({ ...vehicleForm, licensePlate })} required />
              <TextInput label="Brand" value={vehicleForm.brand} onChange={(brand) => setVehicleForm({ ...vehicleForm, brand })} required />
              <TextInput label="Model" value={vehicleForm.model} onChange={(model) => setVehicleForm({ ...vehicleForm, model })} required />
              <NumberInput label="Year" value={vehicleForm.year} onChange={(year) => setVehicleForm({ ...vehicleForm, year })} required />
              <SelectInput label="Vehicle type" value={vehicleForm.vehicleType} values={["CAR", "VAN", "TRUCK", "SERVICE", "RENTAL"]} onChange={(vehicleType) => setVehicleForm({ ...vehicleForm, vehicleType })} />
              <TextInput label="VIN optional" value={vehicleForm.vin} onChange={(vin) => setVehicleForm({ ...vehicleForm, vin })} />
              <SelectInput label="Fuel type" value={vehicleForm.fuelType} values={["DIESEL", "PETROL", "HYBRID", "ELECTRIC"]} onChange={(fuelType) => setVehicleForm({ ...vehicleForm, fuelType })} />
              <NumberInput label="L / 100 km" step="0.1" value={vehicleForm.averageConsumptionL100km} onChange={(averageConsumptionL100km) => setVehicleForm({ ...vehicleForm, averageConsumptionL100km })} required />
              <SelectInput label="Status" value={vehicleForm.status} values={["OFFLINE", "IDLE", "MOVING", "MAINTENANCE"]} onChange={(statusValue) => setVehicleForm({ ...vehicleForm, status: statusValue })} />
              <div className="form-actions">
                <button className="button"><Plus size={16} /> {editingId ? "Save" : "Add"}</button>
                {editingId ? <button className="button quiet" type="button" onClick={() => { setEditingId(""); setVehicleForm(defaultVehicle); }}>Cancel</button> : null}
              </div>
            </form>
          </Panel>
        ) : null}
        <Panel title="Assigned GPS devices" className="wide-panel">
          <DataTable
            rows={devices}
            empty="No tracker devices."
            columns={[
              ["Device code", (device) => device.deviceCode],
              ["Vehicle", (device) => device.vehicle.licensePlate],
              ["Last seen", (device) => <DateValue value={device.lastSeenAt} />],
              ["Status", (device) => <StatusBadge value={device.status} />],
              ...(canWrite ? [["", (device) => <IconAction icon={Trash2} label="Delete device" onClick={() => removeDevice(device.id)} />]] : [])
            ]}
          />
        </Panel>
        {canWrite ? (
          <Panel title="Attach tracker">
            <form className="form-grid" onSubmit={submitDevice}>
              <SelectVehicle value={deviceForm.vehicleId} vehicles={vehicles} onChange={(vehicleId) => setDeviceForm({ ...deviceForm, vehicleId })} />
              <TextInput label="Device code" value={deviceForm.deviceCode} onChange={(deviceCode) => setDeviceForm({ ...deviceForm, deviceCode })} required />
              <TextInput label="Label" value={deviceForm.label} onChange={(deviceLabel) => setDeviceForm({ ...deviceForm, label: deviceLabel })} />
              <button className="button">Create tracker</button>
            </form>
          </Panel>
        ) : null}
      </div>
    </>
  );
}

export function VehicleDetailPage() {
  const { id } = useParams();
  const [vehicle, setVehicle] = useState(null);
  const [utilization, setUtilization] = useState(null);
  const [financial, setFinancial] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([fleetApi.vehicle(id), fleetApi.utilizationVehicle(id), fleetApi.financialVehicle(id)])
      .then(([vehicleData, utilizationData, financialData]) => {
        setVehicle(vehicleData);
        setUtilization(utilizationData);
        setFinancial(financialData);
      })
      .catch((requestError) => setError(readableError(requestError)));
  }, [id]);

  if (error) return <ErrorBlock message={error} />;
  if (!vehicle) return <LoadingBlock label="Loading vehicle detail..." />;

  const fuelCost = vehicle.fuelEntries.reduce((total, entry) => total + entry.totalCost, 0);
  const maintenanceCost = vehicle.maintenanceRecords
    .filter((record) => record.completed)
    .reduce((total, record) => total + record.cost, 0);

  return (
    <>
      <PageTitle
        eyebrow={vehicle.licensePlate}
        title={vehicle.name}
        description={`${vehicle.brand} ${vehicle.model} ${vehicle.year} with vehicle-level telemetry and operating cost history.`}
        actions={<StatusBadge value={vehicle.status} />}
      />
      <div className="detail-grid">
        <Panel title="Basic info">
          <DefinitionList
            rows={[
              ["Assigned driver", vehicle.assignedDriver?.name || "Unassigned"],
              ["Tracker", vehicle.trackerDevice?.deviceCode || "No device"],
              ["Fuel type", label(vehicle.fuelType)],
              ["Average consumption", `${vehicle.averageConsumptionL100km} L/100 km`],
              ["Odometer", <NumberValue value={vehicle.currentOdometerKm} suffix=" km" />],
              ["Last ping", <DateValue value={vehicle.lastPingAt} />]
            ]}
          />
        </Panel>
        <Panel title="Cost summary">
          <div className="cost-summary">
            <strong><Money value={financial?.vehicle?.totalExpense ?? fuelCost + maintenanceCost} /></strong>
            <span>Tracked recent operating cost</span>
            <p>Fuel <Money value={financial?.vehicle?.fuelExpense ?? fuelCost} /> and maintenance <Money value={financial?.vehicle?.maintenanceExpense ?? maintenanceCost} />.</p>
          </div>
        </Panel>
        {financial?.vehicle ? (
          <Panel title="Financial performance" className="span-two">
            <div className="metric-grid utilization-detail">
              <MetricCard title="Total cost" value={<Money value={financial.vehicle.totalExpense} />} detail="Selected period" tone="cost" />
              <MetricCard title="Cost per km" value={<Money value={financial.vehicle.costPerKm} />} detail={`${financial.vehicle.distanceKm} km`} tone="good" />
              <MetricCard title="Cost per trip" value={<Money value={financial.vehicle.costPerTrip} />} detail={`${financial.vehicle.tripsCompleted} trips`} />
              <MetricCard title="Profit / loss" value={<Money value={financial.vehicle.profit} />} detail={<StatusBadge value={financial.vehicle.financialStatus} />} tone={financial.vehicle.profit >= 0 ? "good" : "risk"} />
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={financial.charts.fuelVsMaintenance}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="fuelExpense" fill="#167c66" radius={[5, 5, 0, 0]} />
                <Bar dataKey="maintenanceExpense" fill="#e2a72f" radius={[5, 5, 0, 0]} />
                <Bar dataKey="otherExpense" fill="#3556b8" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Panel>
        ) : null}
        {utilization?.vehicle ? (
          <Panel title="Utilization and efficiency" className="span-two">
            <div className="metric-grid utilization-detail">
              <MetricCard title="Utilization rate" value={<NumberValue value={utilization.vehicle.utilizationRate} suffix="%" />} detail={utilization.vehicle.utilizationBand} />
              <MetricCard title="Moving time" value={<NumberValue value={utilization.vehicle.movingHours} suffix=" h" />} detail="Selected period" tone="good" />
              <MetricCard title="Idle time" value={<NumberValue value={utilization.vehicle.idleHours} suffix=" h" />} detail={`${utilization.vehicle.idleSharePercent}% of active time`} tone="cost" />
              <MetricCard title="Daily distance" value={<NumberValue value={utilization.vehicle.averageDailyDistanceKm} suffix=" km" />} detail={`${utilization.vehicle.activeDays} active days`} tone="accent" />
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={utilization.charts.dailyActivityTrend}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Line dataKey="movingHours" stroke="#167c66" strokeWidth={3} type="monotone" />
                <Line dataKey="idleHours" stroke="#e2a72f" strokeWidth={3} type="monotone" />
              </LineChart>
            </ResponsiveContainer>
          </Panel>
        ) : null}
        <Panel title="Recent GPS locations" className="span-two">
          <DataTable
            rows={vehicle.locations}
            empty="No pings yet."
            columns={[
              ["Recorded", (ping) => <DateValue value={ping.recordedAt} />],
              ["Coordinates", (ping) => `${ping.latitude.toFixed(5)}, ${ping.longitude.toFixed(5)}`],
              ["Speed", (ping) => <NumberValue value={ping.speedKmh} suffix=" km/h" />],
              ["Fuel", (ping) => <NumberValue value={ping.fuelLevelPercent} suffix="%" />]
            ]}
          />
        </Panel>
        <Panel title="Recent trips">
          <MiniRows
            rows={vehicle.trips}
            empty="No trips."
            render={(trip) => <Link to={`/app/trips/${trip.id}`}>{trip.startLabel} to {trip.endLabel} / {trip.distanceKm} km</Link>}
          />
        </Panel>
        <Panel title="Fuel records">
          <MiniRows rows={vehicle.fuelEntries} empty="No fuel receipts." render={(entry) => <span><DateValue value={entry.entryDate} withTime={false} /> / <Money value={entry.totalCost} /></span>} />
        </Panel>
        <Panel title="Maintenance records">
          <MiniRows rows={vehicle.maintenanceRecords} empty="No service records." render={(record) => <span>{record.title} / <StatusBadge value={record.completed ? "COMPLETED" : "PENDING"} /></span>} />
        </Panel>
        <Panel
          title="Vehicle documents"
          action={<Link className="button quiet" to={`/app/documents?vehicleId=${vehicle.id}`}>Quick add</Link>}
        >
          <MiniRows
            rows={vehicle.documents || []}
            empty="No linked documents."
            render={(document) => (
              <span>
                {label(document.documentType)} / <DateValue value={document.expirationDate} withTime={false} /> / <StatusBadge value={document.status} />
              </span>
            )}
          />
        </Panel>
        <Panel title="Vehicle alerts">
          <MiniRows rows={vehicle.alerts} empty="No alerts." render={(alert) => <span>{alert.message}</span>} />
        </Panel>
      </div>
    </>
  );
}

export function DriversPage() {
  const { canWrite } = useAuth();
  const [drivers, setDrivers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [driverForm, setDriverForm] = useState(defaultDriver);
  const [editingId, setEditingId] = useState("");
  const [detail, setDetail] = useState(null);
  const [safetyDetail, setSafetyDetail] = useState(null);
  const [notice, setNotice] = useState(null);
  const [state, setState] = useState({ loading: true, error: "" });

  const refresh = useCallback(() => {
    Promise.all([fleetApi.drivers(), fleetApi.vehicles()])
      .then(([driverRows, vehicleRows]) => {
        setDrivers(driverRows);
        setVehicles(vehicleRows);
      })
      .catch((error) => setState({ loading: false, error: readableError(error) }))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, []);

  useEffect(() => refresh(), [refresh]);

  async function submit(event) {
    event.preventDefault();
    const payload = {
      ...driverForm,
      email: driverForm.email || null,
      licenseNumber: driverForm.licenseNumber || null,
      notes: driverForm.notes || null,
      assignedVehicleId: driverForm.assignedVehicleId || null
    };

    try {
      if (editingId) await fleetApi.updateDriver(editingId, payload);
      else await fleetApi.createDriver(payload);
      setDriverForm(defaultDriver);
      setEditingId("");
      setNotice({ message: editingId ? "Driver updated." : "Driver created." });
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  async function openDetail(id) {
    try {
      const [driver, safety] = await Promise.all([fleetApi.driver(id), fleetApi.safetyDriver(id)]);
      setDetail(driver);
      setSafetyDetail(safety);
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  async function remove(id) {
    try {
      await fleetApi.deleteDriver(id);
      setNotice({ message: "Driver deleted." });
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  return (
    <>
      <PageTitle eyebrow="Driver management" title="Drivers and assignments" description="Assign people to vehicles and review their linked trip history." />
      <Notice notice={notice} />
      <div className="management-grid">
        <Panel title="Drivers" className="wide-panel">
          {state.error ? <ErrorBlock message={state.error} /> : null}
          {state.loading ? <LoadingBlock /> : (
            <DataTable
              rows={drivers}
              empty="No drivers."
              columns={[
                ["Name", (driver) => <button className="table-link" onClick={() => openDetail(driver.id)}>{driver.name}</button>],
                ["Phone", (driver) => driver.phone],
                ["Vehicle", (driver) => driver.assignedVehicle?.licensePlate || "Unassigned"],
                ["Employment", (driver) => <StatusBadge value={driver.active ? "ACTIVE" : "INACTIVE"} />],
                ...(canWrite ? [["", (driver) => <TableActions edit={() => { setEditingId(driver.id); setDriverForm({ ...defaultDriver, ...driver, assignedVehicleId: driver.assignedVehicleId || "" }); }} remove={() => remove(driver.id)} />]] : [])
              ]}
            />
          )}
        </Panel>
        {canWrite ? (
          <Panel title={editingId ? "Edit driver" : "Add driver"}>
            <form className="form-grid" onSubmit={submit}>
              <TextInput label="Name" value={driverForm.name} onChange={(name) => setDriverForm({ ...driverForm, name })} required />
              <TextInput label="Phone" value={driverForm.phone} onChange={(phone) => setDriverForm({ ...driverForm, phone })} required />
              <TextInput label="Email" type="email" value={driverForm.email} onChange={(email) => setDriverForm({ ...driverForm, email })} />
              <TextInput label="License number" value={driverForm.licenseNumber} onChange={(licenseNumber) => setDriverForm({ ...driverForm, licenseNumber })} />
              <SelectVehicle value={driverForm.assignedVehicleId} vehicles={vehicles} onChange={(assignedVehicleId) => setDriverForm({ ...driverForm, assignedVehicleId })} allowBlank />
              <label className="checkbox-line"><input type="checkbox" checked={driverForm.active} onChange={(event) => setDriverForm({ ...driverForm, active: event.target.checked })} /> Active driver</label>
              <TextArea label="Notes" value={driverForm.notes} onChange={(notes) => setDriverForm({ ...driverForm, notes })} />
              <button className="button">{editingId ? "Save driver" : "Create driver"}</button>
            </form>
          </Panel>
        ) : null}
        <Panel title="Driver detail" className="span-all">
          {detail ? (
            <div className="driver-detail">
              <DefinitionList rows={[["Name", detail.name], ["Assigned vehicle", detail.assignedVehicle?.licensePlate || "Unassigned"], ["Email", detail.email || "Not set"], ["License", detail.licenseNumber || "Not set"]]} />
              {safetyDetail ? <DriverSafetyDetail safety={safetyDetail} /> : null}
              <MiniRows rows={detail.trips} empty="No linked trips." render={(trip) => <Link to={`/app/trips/${trip.id}`}>{trip.vehicle.licensePlate} / {trip.startLabel} to {trip.endLabel}</Link>} />
            </div>
          ) : <EmptyBlock message="Select a driver to view linked trips." />}
        </Panel>
      </div>
    </>
  );
}

export function TripsPage() {
  const [trips, setTrips] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [filters, setFilters] = useState({ vehicleId: "", driverId: "", startDate: "", endDate: "" });
  const [state, setState] = useState({ loading: true, error: "" });

  const refresh = useCallback(() => {
    setState({ loading: true, error: "" });
    fleetApi.trips(cleanFilters(filters))
      .then(setTrips)
      .catch((error) => setState({ loading: false, error: readableError(error) }))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, [filters]);

  useEffect(() => {
    Promise.all([fleetApi.vehicles(), fleetApi.drivers()]).then(([vehicleRows, driverRows]) => {
      setVehicles(vehicleRows);
      setDrivers(driverRows);
    });
  }, []);

  useEffect(() => refresh(), [refresh]);

  return (
    <>
      <PageTitle eyebrow="Trip history" title="Routes and trip efficiency" description="Review vehicle movement history, duration, speed, idle time, and distance." />
      <Panel title="Trip filters">
        <div className="toolbar trip-filters">
          <SelectVehicle bare value={filters.vehicleId} vehicles={vehicles} onChange={(vehicleId) => setFilters({ ...filters, vehicleId })} allowBlank />
          <select value={filters.driverId} onChange={(event) => setFilters({ ...filters, driverId: event.target.value })}>
            <option value="">All drivers</option>
            {drivers.map((driver) => <option value={driver.id} key={driver.id}>{driver.name}</option>)}
          </select>
          <input type="date" value={filters.startDate} onChange={(event) => setFilters({ ...filters, startDate: event.target.value })} />
          <input type="date" value={filters.endDate} onChange={(event) => setFilters({ ...filters, endDate: event.target.value })} />
        </div>
      </Panel>
      <Panel title="Trips">
        {state.error ? <ErrorBlock message={state.error} /> : null}
        {state.loading ? <LoadingBlock /> : (
          <DataTable
            rows={trips}
            empty="No trips for this filter."
            columns={[
              ["Vehicle", (trip) => <RowLink to={`/app/trips/${trip.id}`}>{trip.vehicle.licensePlate}</RowLink>],
              ["Driver", (trip) => trip.driver?.name || "Unassigned"],
              ["Route", (trip) => `${trip.startLabel} to ${trip.endLabel}`],
              ["Start", (trip) => <DateValue value={trip.startedAt} />],
              ["Distance", (trip) => <NumberValue value={trip.distanceKm} suffix=" km" />],
              ["Avg speed", (trip) => <NumberValue value={trip.averageSpeedKmh} suffix=" km/h" />]
            ]}
          />
        )}
      </Panel>
    </>
  );
}

export function TripDetailPage() {
  const { id } = useParams();
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fleetApi.trip(id).then(setTrip).catch((requestError) => setError(readableError(requestError)));
  }, [id]);

  if (error) return <ErrorBlock message={error} />;
  if (!trip) return <LoadingBlock label="Loading trip route..." />;

  return (
    <>
      <PageTitle eyebrow="Trip detail" title={`${trip.startLabel} to ${trip.endLabel}`} description={`${trip.vehicle.licensePlate} with operational trip statistics.`} />
      <div className="detail-grid">
        <Panel title="Trip statistics">
          <DefinitionList rows={[
            ["Driver", trip.driver?.name || "Unassigned"],
            ["Start", <DateValue value={trip.startedAt} />],
            ["End", <DateValue value={trip.endedAt} />],
            ["Duration", `${trip.durationMinutes} minutes`],
            ["Distance", `${trip.distanceKm} km`],
            ["Average speed", `${trip.averageSpeedKmh} km/h`],
            ["Maximum speed", `${trip.maximumSpeedKmh} km/h`],
            ["Idle time", `${trip.idleMinutes} minutes`]
          ]} />
        </Panel>
        <Panel title="Trip route" className="span-two map-card">
          <SimpleRouteMap points={trip.routePoints} />
        </Panel>
      </div>
    </>
  );
}

export function GeofencesPage() {
  const { canWrite } = useAuth();
  const [geofences, setGeofences] = useState([]);
  const [form, setForm] = useState(defaultGeofence);
  const [editingId, setEditingId] = useState("");
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    fleetApi.geofences().then(setGeofences).catch((requestError) => setError(readableError(requestError)));
  }, []);

  useEffect(() => refresh(), [refresh]);

  async function submit(event) {
    event.preventDefault();
    const payload = {
      ...form,
      centerLatitude: Number(form.centerLatitude),
      centerLongitude: Number(form.centerLongitude),
      radiusMeters: Number(form.radiusMeters),
      description: form.description || null
    };
    try {
      if (editingId) await fleetApi.updateGeofence(editingId, payload);
      else await fleetApi.createGeofence(payload);
      setNotice({ message: editingId ? "Geofence updated." : "Geofence created." });
      setEditingId("");
      setForm(defaultGeofence);
      refresh();
    } catch (requestError) {
      setNotice({ type: "error", message: readableError(requestError) });
    }
  }

  async function remove(id) {
    try {
      await fleetApi.deleteGeofence(id);
      setNotice({ message: "Geofence deleted." });
      refresh();
    } catch (requestError) {
      setNotice({ type: "error", message: readableError(requestError) });
    }
  }

  if (error) return <ErrorBlock message={error} />;

  return (
    <>
      <PageTitle eyebrow="Geofencing" title="Operational zones" description="Circular zones trigger entry and exit alerts when telemetry crosses their boundary." />
      <Notice notice={notice} />
      <div className="management-grid">
        <Panel title="Geofences" className="wide-panel">
          <DataTable
            rows={geofences}
            empty="No geofences."
            columns={[
              ["Name", (geofence) => geofence.name],
              ["Center", (geofence) => `${geofence.centerLatitude.toFixed(4)}, ${geofence.centerLongitude.toFixed(4)}`],
              ["Radius", (geofence) => `${geofence.radiusMeters} m`],
              ...(canWrite ? [["", (geofence) => <TableActions edit={() => { setEditingId(geofence.id); setForm({ ...geofence, description: geofence.description || "" }); }} remove={() => remove(geofence.id)} />]] : [])
            ]}
          />
        </Panel>
        {canWrite ? (
          <Panel title={editingId ? "Edit geofence" : "Add geofence"}>
            <form className="form-grid" onSubmit={submit}>
              <TextInput label="Name" value={form.name} onChange={(name) => setForm({ ...form, name })} required />
              <NumberInput label="Latitude" step="0.0001" value={form.centerLatitude} onChange={(centerLatitude) => setForm({ ...form, centerLatitude })} />
              <NumberInput label="Longitude" step="0.0001" value={form.centerLongitude} onChange={(centerLongitude) => setForm({ ...form, centerLongitude })} />
              <NumberInput label="Radius meters" value={form.radiusMeters} onChange={(radiusMeters) => setForm({ ...form, radiusMeters })} />
              <TextArea label="Description" value={form.description} onChange={(description) => setForm({ ...form, description })} />
              <button className="button">{editingId ? "Save geofence" : "Create geofence"}</button>
            </form>
          </Panel>
        ) : null}
        <Panel title="Zone map" className="span-all map-card">
          <MapContainer center={[44.4268, 26.1025]} zoom={11} className="small-map">
            <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            {geofences.map((geofence) => (
              <Circle key={geofence.id} center={[geofence.centerLatitude, geofence.centerLongitude]} radius={geofence.radiusMeters} pathOptions={{ color: "#167c66", fillOpacity: 0.12 }} />
            ))}
          </MapContainer>
        </Panel>
      </div>
    </>
  );
}

export function AlertsPage() {
  const { canWrite } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [filters, setFilters] = useState({ type: "", severity: "", acknowledged: "" });
  const [state, setState] = useState({ loading: true, error: "" });
  const [notice, setNotice] = useState(null);

  const refresh = useCallback(() => {
    setState({ loading: true, error: "" });
    fleetApi.alerts(cleanFilters(filters))
      .then(setAlerts)
      .catch((error) => setState({ loading: false, error: readableError(error) }))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, [filters]);

  useEffect(() => refresh(), [refresh]);

  async function acknowledge(id) {
    try {
      await fleetApi.acknowledgeAlert(id);
      setNotice({ message: "Alert acknowledged." });
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  return (
    <>
      <PageTitle eyebrow="Alerts" title="Events needing attention" description="Telemetry, geofences, fuel level, maintenance, and offline devices become auditable alerts." />
      <Notice notice={notice} />
      <Panel title="Alert filters">
        <div className="toolbar">
          <select value={filters.type} onChange={(event) => setFilters({ ...filters, type: event.target.value })}>
            <option value="">All types</option>
            {["SPEED_LIMIT", "GEOFENCE_ENTER", "GEOFENCE_EXIT", "DEVICE_OFFLINE", "LONG_IDLE", "MAINTENANCE_DUE", "LOW_FUEL", "HARSH_BRAKING", "DOCUMENT_EXPIRING", "DOCUMENT_EXPIRED"].map((value) => <option key={value}>{value}</option>)}
          </select>
          <select value={filters.severity} onChange={(event) => setFilters({ ...filters, severity: event.target.value })}>
            <option value="">All severities</option>
            {["INFO", "WARNING", "CRITICAL"].map((value) => <option key={value}>{value}</option>)}
          </select>
          <select value={filters.acknowledged} onChange={(event) => setFilters({ ...filters, acknowledged: event.target.value })}>
            <option value="">All status</option>
            <option value="false">Open</option>
            <option value="true">Acknowledged</option>
          </select>
        </div>
      </Panel>
      <Panel title="Alert log">
        {state.error ? <ErrorBlock message={state.error} /> : null}
        {state.loading ? <LoadingBlock /> : (
          <DataTable rows={alerts} empty="No alerts." columns={[
            ["Created", (alert) => <DateValue value={alert.createdAt} />],
            ["Vehicle", (alert) => alert.vehicle?.licensePlate || "Fleet"],
            ["Type", (alert) => label(alert.type)],
            ["Severity", (alert) => <StatusBadge value={alert.severity} />],
            ["Message", (alert) => alert.message],
            ["Status", (alert) => alert.acknowledged ? `Acknowledged by ${alert.acknowledgedBy?.name || "user"}` : canWrite ? <button className="button compact" onClick={() => acknowledge(alert.id)}>Acknowledge</button> : "Open"]
          ]} />
        )}
      </Panel>
    </>
  );
}

export function MaintenancePage() {
  const { canWrite } = useAuth();
  const [records, setRecords] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [notice, setNotice] = useState(null);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState({ vehicleId: "", title: "", description: "", dueDate: "", dueOdometerKm: "", cost: 0, provider: "", notes: "" });

  const refresh = useCallback(() => {
    Promise.all([fleetApi.maintenance(), fleetApi.vehicles()]).then(([recordRows, vehicleRows]) => {
      setRecords(recordRows);
      setVehicles(vehicleRows);
      setForm((current) => ({ ...current, vehicleId: current.vehicleId || vehicleRows[0]?.id || "" }));
    }).catch((error) => setNotice({ type: "error", message: readableError(error) }));
  }, []);

  useEffect(() => refresh(), [refresh]);

  async function submit(event) {
    event.preventDefault();
    const payload = {
      ...form,
      dueDate: form.dueDate ? dateInputToIso(form.dueDate) : null,
      dueOdometerKm: form.dueOdometerKm ? Number(form.dueOdometerKm) : null,
      cost: Number(form.cost),
      description: form.description || null,
      provider: form.provider || null,
      notes: form.notes || null
    };
    try {
      if (editingId) await fleetApi.updateMaintenance(editingId, payload);
      else await fleetApi.createMaintenance(payload);
      setNotice({ message: editingId ? "Maintenance task updated." : "Maintenance task created." });
      setEditingId("");
      setForm((current) => ({ ...current, title: "", description: "", dueDate: "", dueOdometerKm: "", cost: 0, provider: "", notes: "" }));
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  async function remove(id) {
    try { await fleetApi.deleteMaintenance(id); setNotice({ message: "Maintenance record deleted." }); refresh(); }
    catch (error) { setNotice({ type: "error", message: readableError(error) }); }
  }

  async function complete(id) {
    try { await fleetApi.completeMaintenance(id); setNotice({ message: "Maintenance record completed." }); refresh(); }
    catch (error) { setNotice({ type: "error", message: readableError(error) }); }
  }

  return (
    <>
      <PageTitle eyebrow="Maintenance" title="Preventive maintenance and downtime control" description="Schedule service work and include completed costs in economic analytics." />
      <Notice notice={notice} />
      <div className="management-grid">
        <Panel title="Service records" className="wide-panel">
          <DataTable rows={records} empty="No maintenance records." columns={[
            ["Vehicle", (record) => record.vehicle.licensePlate],
            ["Task", (record) => record.title],
            ["Due", (record) => <DateValue value={record.dueDate} withTime={false} />],
            ["Cost", (record) => <Money value={record.cost} />],
            ["Status", (record) => <StatusBadge value={record.completed ? "COMPLETED" : "UPCOMING"} />],
            ...(canWrite ? [["", (record) => <MaintenanceActions record={record} edit={() => { setEditingId(record.id); setForm({ ...form, ...record, dueDate: asDateInput(record.dueDate), dueOdometerKm: record.dueOdometerKm || "", description: record.description || "", provider: record.provider || "", notes: record.notes || "" }); }} complete={() => complete(record.id)} remove={() => remove(record.id)} />]] : [])
          ]} />
        </Panel>
        {canWrite ? (
          <Panel title={editingId ? "Edit maintenance" : "Add maintenance"}>
            <form className="form-grid" onSubmit={submit}>
              <SelectVehicle value={form.vehicleId} vehicles={vehicles} onChange={(vehicleId) => setForm({ ...form, vehicleId })} />
              <TextInput label="Service title" value={form.title} onChange={(title) => setForm({ ...form, title })} required />
              <TextArea label="Description" value={form.description} onChange={(description) => setForm({ ...form, description })} />
              <TextInput label="Due date" type="date" value={form.dueDate} onChange={(dueDate) => setForm({ ...form, dueDate })} />
              <NumberInput label="Due odometer" value={form.dueOdometerKm} onChange={(dueOdometerKm) => setForm({ ...form, dueOdometerKm })} />
              <NumberInput label="Estimated or final cost" step="0.01" value={form.cost} onChange={(cost) => setForm({ ...form, cost })} />
              <TextInput label="Provider" value={form.provider} onChange={(provider) => setForm({ ...form, provider })} />
              <TextArea label="Notes" value={form.notes} onChange={(notes) => setForm({ ...form, notes })} />
              <button className="button">{editingId ? "Save task" : "Create task"}</button>
            </form>
          </Panel>
        ) : null}
      </div>
    </>
  );
}

export function FuelPage() {
  const { canWrite } = useAuth();
  const [entries, setEntries] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [notice, setNotice] = useState(null);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState({ vehicleId: "", entryDate: asDateInput(new Date()), liters: 35, pricePerLiter: 7.3, odometerKm: "", notes: "" });

  const refresh = useCallback(() => {
    Promise.all([fleetApi.fuel(), fleetApi.vehicles()]).then(([fuelRows, vehicleRows]) => {
      setEntries(fuelRows);
      setVehicles(vehicleRows);
      setForm((current) => ({ ...current, vehicleId: current.vehicleId || vehicleRows[0]?.id || "" }));
    }).catch((error) => setNotice({ type: "error", message: readableError(error) }));
  }, []);

  useEffect(() => refresh(), [refresh]);

  async function submit(event) {
    event.preventDefault();
    const payload = {
      vehicleId: form.vehicleId,
      entryDate: dateInputToIso(form.entryDate),
      liters: Number(form.liters),
      pricePerLiter: Number(form.pricePerLiter),
      odometerKm: form.odometerKm ? Number(form.odometerKm) : null,
      notes: form.notes || null
    };
    try {
      if (editingId) await fleetApi.updateFuel(editingId, payload);
      else await fleetApi.createFuel(payload);
      setNotice({ message: editingId ? "Fuel entry updated." : "Fuel entry created." });
      setEditingId("");
      setForm((current) => ({ ...current, liters: 35, pricePerLiter: 7.3, odometerKm: "", notes: "" }));
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  async function remove(id) {
    try { await fleetApi.deleteFuel(id); setNotice({ message: "Fuel entry deleted." }); refresh(); }
    catch (error) { setNotice({ type: "error", message: readableError(error) }); }
  }

  return (
    <>
      <PageTitle eyebrow="Fuel expenses" title="Fuel cost history" description="Receipts link energy spend to vehicles, route work, and operating cost per kilometer." />
      <Notice notice={notice} />
      <div className="management-grid">
        <Panel title="Fuel entries" className="wide-panel">
          <DataTable rows={entries} empty="No fuel entries." columns={[
            ["Date", (entry) => <DateValue value={entry.entryDate} withTime={false} />],
            ["Vehicle", (entry) => entry.vehicle.licensePlate],
            ["Liters", (entry) => <NumberValue value={entry.liters} suffix=" L" />],
            ["Price/L", (entry) => <Money value={entry.pricePerLiter} />],
            ["Total", (entry) => <Money value={entry.totalCost} />],
            ...(canWrite ? [["", (entry) => <TableActions edit={() => { setEditingId(entry.id); setForm({ vehicleId: entry.vehicleId, entryDate: asDateInput(entry.entryDate), liters: entry.liters, pricePerLiter: entry.pricePerLiter, odometerKm: entry.odometerKm || "", notes: entry.notes || "" }); }} remove={() => remove(entry.id)} />]] : [])
          ]} />
        </Panel>
        {canWrite ? (
          <Panel title={editingId ? "Edit fuel entry" : "Add fuel entry"}>
            <form className="form-grid" onSubmit={submit}>
              <SelectVehicle value={form.vehicleId} vehicles={vehicles} onChange={(vehicleId) => setForm({ ...form, vehicleId })} />
              <TextInput label="Date" type="date" value={form.entryDate} onChange={(entryDate) => setForm({ ...form, entryDate })} required />
              <NumberInput label="Liters" step="0.1" value={form.liters} onChange={(liters) => setForm({ ...form, liters })} />
              <NumberInput label="Price per liter" step="0.01" value={form.pricePerLiter} onChange={(pricePerLiter) => setForm({ ...form, pricePerLiter })} />
              <NumberInput label="Odometer" value={form.odometerKm} onChange={(odometerKm) => setForm({ ...form, odometerKm })} />
              <TextArea label="Notes" value={form.notes} onChange={(notes) => setForm({ ...form, notes })} />
              <button className="button">{editingId ? "Save receipt" : "Add receipt"}</button>
            </form>
          </Panel>
        ) : null}
      </div>
    </>
  );
}

function DriverSafetyDetail({ safety }) {
  const score = safety.score;

  return (
    <div className="driver-safety-detail">
      <div className="safety-score-card">
        <span>Safety score</span>
        <strong>{score.score}</strong>
        <StatusBadge value={score.riskLevel} />
        <p>
          {score.speedingCount} speeding, {score.harshBrakingCount} harsh braking,{" "}
          {score.harshAccelerationCount} harsh acceleration, {score.idleMinutes} idle minutes.
        </p>
      </div>
      <div className="driver-safety-charts">
        <div>
          <h3>Risk distribution</h3>
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={safety.charts.riskDistribution}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="type" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#d04b38" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div>
          <h3>Trend over time</h3>
          <ResponsiveContainer width="100%" height={170}>
            <LineChart data={safety.charts.trendOverTime}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Line dataKey="count" stroke="#3556b8" strokeWidth={3} type="monotone" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
      <DataTable
        rows={safety.recentEvents}
        empty="No behavior events for this driver."
        columns={[
          ["Time", (event) => <DateValue value={event.occurredAt} />],
          ["Vehicle", (event) => event.vehicle.licensePlate],
          ["Event", (event) => label(event.eventType)],
          ["Severity", (event) => <StatusBadge value={event.severity} />],
          ["Value", (event) => behaviorEventValue(event)]
        ]}
      />
    </div>
  );
}

function VehiclesTable({ rows, canWrite, edit, remove }) {
  return (
    <DataTable
      rows={rows}
      empty="No vehicles match this filter."
      columns={[
        ["Vehicle", (vehicle) => <RowLink to={`/app/vehicles/${vehicle.id}`}>{vehicle.name}</RowLink>],
        ["Plate", (vehicle) => vehicle.licensePlate],
        ["Driver", (vehicle) => vehicle.assignedDriver?.name || "Unassigned"],
        ["Tracker", (vehicle) => vehicle.trackerDevice?.deviceCode || "No device"],
        ["Status", (vehicle) => <StatusBadge value={vehicle.status} />],
        ["Last ping", (vehicle) => <DateValue value={vehicle.lastPingAt} />],
        ...(canWrite ? [["", (vehicle) => <TableActions edit={() => edit(vehicle)} remove={() => remove(vehicle.id)} />]] : [])
      ]}
    />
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

function TableActions({ edit, remove }) {
  return <div className="table-actions"><IconAction icon={Pencil} label="Edit" onClick={edit} /><IconAction icon={Trash2} label="Delete" onClick={remove} /></div>;
}

function MaintenanceActions({ record, edit, complete, remove }) {
  return <div className="table-actions"><IconAction icon={Pencil} label="Edit" onClick={edit} />{!record.completed ? <button className="button compact" onClick={complete}>Complete</button> : null}<IconAction icon={Trash2} label="Delete" onClick={remove} /></div>;
}

function IconAction({ icon: Icon, label: actionLabel, onClick }) {
  return <button className="icon-button" type="button" aria-label={actionLabel} title={actionLabel} onClick={onClick}><Icon size={16} /></button>;
}

function TextInput({ label: inputLabel, value, onChange, type = "text", ...props }) {
  return <label><span>{inputLabel}</span><input type={type} value={value} onChange={(event) => onChange(event.target.value)} {...props} /></label>;
}

function NumberInput(props) {
  return <TextInput {...props} type="number" onChange={props.onChange} />;
}

function TextArea({ label: inputLabel, value, onChange }) {
  return <label><span>{inputLabel}</span><textarea value={value} onChange={(event) => onChange(event.target.value)} rows="3" /></label>;
}

function SelectInput({ label: inputLabel, value, values, onChange }) {
  return <label><span>{inputLabel}</span><select value={value} onChange={(event) => onChange(event.target.value)}>{values.map((item) => <option key={item}>{item}</option>)}</select></label>;
}

function SelectVehicle({ value, vehicles, onChange, allowBlank = false, bare = false }) {
  const select = <select value={value} onChange={(event) => onChange(event.target.value)}><option value="">{allowBlank ? "Unassigned / all vehicles" : "Choose vehicle"}</option>{vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.licensePlate} / {vehicle.name}</option>)}</select>;
  return bare ? select : <label><span>Vehicle</span>{select}</label>;
}

function DefinitionList({ rows }) {
  return <dl className="definition-list">{rows.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>;
}

function MiniRows({ rows, render, empty }) {
  return rows.length ? <div className="mini-rows">{rows.map((row) => <div key={row.id}>{render(row)}</div>)}</div> : <p className="muted">{empty}</p>;
}

function SimpleRouteMap({ points }) {
  const route = compactRoute(points);
  const center = route[0] || [44.4268, 26.1025];
  return <MapContainer center={center} zoom={12} className="small-map"><TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" /><Polyline positions={route} pathOptions={{ color: "#d04b38", weight: 4 }} /></MapContainer>;
}

function cleanFilters(filters) {
  return Object.fromEntries(
    Object.entries(filters)
      .filter(([, value]) => value !== "")
      .map(([key, value]) => [key, key.endsWith("Date") ? dateInputToIso(value) : value])
  );
}

function dateInputToIso(value) {
  return new Date(`${value}T12:00:00`).toISOString();
}

function asDateInput(value) {
  if (!value) return "";
  return new Date(value).toISOString().slice(0, 10);
}

function behaviorEventValue(event) {
  if (event.eventType === "EXCESSIVE_IDLE") return `${event.eventValue || 0} min`;
  if (event.eventType === "SPEEDING") return `${Math.round(event.eventValue || 0)} km/h`;
  if (event.eventType === "HARSH_CORNERING") return `${Math.round(event.eventValue || 0)} deg`;
  return `${Math.round(event.eventValue || 0)} km/h change`;
}

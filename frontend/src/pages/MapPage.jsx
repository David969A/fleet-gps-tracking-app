import L from "leaflet";
import { Filter, Route, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Circle, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import { io } from "socket.io-client";
import { DateValue, ErrorBlock, LoadingBlock, NumberValue, PageTitle, Panel, StatusBadge, compactRoute } from "../components/ui.jsx";
import { fleetApi, readableError, tokenKey } from "../services/api.js";

const bucharest = [44.4268, 26.1025];

export function MapPage() {
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [geofences, setGeofences] = useState([]);
  const [selected, setSelected] = useState(null);
  const [routePoints, setRoutePoints] = useState([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [liveAlert, setLiveAlert] = useState("");
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    driverId: "",
    showGeofences: true,
    showMarkers: true,
    showTrail: true
  });

  useEffect(() => {
    Promise.all([fleetApi.vehicles(), fleetApi.drivers(), fleetApi.geofences()])
      .then(([vehicleRows, driverRows, geofenceRows]) => {
        setVehicles(vehicleRows);
        setDrivers(driverRows);
        setGeofences(geofenceRows);
        setSelected(vehicleRows[0] || null);
      })
      .catch((requestError) => setError(readableError(requestError)))
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL || window.location.origin, {
      auth: { token: localStorage.getItem(tokenKey) }
    });

    socket.on("vehicle:location", ({ vehicle, ping }) => {
      setVehicles((rows) => rows.map((row) => (row.id === vehicle.id ? { ...row, ...vehicle } : row)));
      setSelected((row) => (row?.id === vehicle.id ? { ...row, ...vehicle } : row));
      setRoutePoints((points) =>
        selected?.id === vehicle.id ? [...points.slice(-79), ping] : points
      );
    });
    socket.on("alert:new", (alert) => setLiveAlert(alert.message));

    return () => socket.disconnect();
  }, [selected?.id]);

  useEffect(() => {
    if (!selected?.id) {
      setRoutePoints([]);
      return;
    }

    fleetApi.routeHistory(selected.id).then(setRoutePoints).catch(() => setRoutePoints([]));
  }, [selected?.id]);

  const filteredVehicles = useMemo(
    () =>
      vehicles.filter((vehicle) => {
        const haystack = `${vehicle.name} ${vehicle.licensePlate}`.toLowerCase();
        const searchMatches = haystack.includes(filters.search.toLowerCase());
        const statusMatches = !filters.status || vehicle.status === filters.status;
        const driverMatches = !filters.driverId || vehicle.assignedDriver?.id === filters.driverId;
        return searchMatches && statusMatches && driverMatches;
      }),
    [vehicles, filters]
  );

  if (error) {
    return <ErrorBlock message={error} />;
  }

  if (!loaded) {
    return <LoadingBlock label="Opening live fleet map..." />;
  }

  return (
    <>
      <PageTitle
        eyebrow="Real-time map"
        title="Live fleet visibility"
        description="Demo trackers publish GPS telemetry every few seconds and markers move without a refresh."
      />
      {liveAlert ? <div className="notice warn">{liveAlert}</div> : null}
      <div className="map-workspace">
        <Panel className="map-filters">
          <div className="filter-title">
            <Filter size={18} />
            <strong>Filters</strong>
          </div>
          <label className="input-icon">
            <Search size={16} />
            <input
              placeholder="Plate or vehicle"
              value={filters.search}
              onChange={(event) => setFilters({ ...filters, search: event.target.value })}
            />
          </label>
          <select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
            <option value="">All statuses</option>
            <option value="MOVING">Moving</option>
            <option value="IDLE">Idle</option>
            <option value="OFFLINE">Offline</option>
            <option value="MAINTENANCE">In maintenance</option>
          </select>
          <select value={filters.driverId} onChange={(event) => setFilters({ ...filters, driverId: event.target.value })}>
            <option value="">All drivers</option>
            {drivers.map((driver) => (
              <option value={driver.id} key={driver.id}>
                {driver.name}
              </option>
            ))}
          </select>
          <div className="toggle-stack">
            <label><input type="checkbox" checked={filters.showMarkers} onChange={(event) => setFilters({ ...filters, showMarkers: event.target.checked })} /> Markers</label>
            <label><input type="checkbox" checked={filters.showTrail} onChange={(event) => setFilters({ ...filters, showTrail: event.target.checked })} /> Selected route trail</label>
            <label><input type="checkbox" checked={filters.showGeofences} onChange={(event) => setFilters({ ...filters, showGeofences: event.target.checked })} /> Geofences</label>
          </div>
          <div className="vehicle-pick-list">
            {filteredVehicles.map((vehicle) => (
              <button
                className={selected?.id === vehicle.id ? "selected" : ""}
                key={vehicle.id}
                type="button"
                onClick={() => setSelected(vehicle)}
              >
                <span>
                  <strong>{vehicle.licensePlate}</strong>
                  <small>{vehicle.name}</small>
                </span>
                <StatusBadge value={vehicle.status} />
              </button>
            ))}
          </div>
        </Panel>
        <section className="fleet-map-panel">
          <MapContainer center={bucharest} zoom={12} scrollWheelZoom className="leaflet-map">
            <TileLayer
              attribution='&copy; OpenStreetMap contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <RouteFitter points={routePoints} selected={selected} />
            {filters.showGeofences
              ? geofences.map((geofence) => (
                  <Circle
                    key={geofence.id}
                    center={[geofence.centerLatitude, geofence.centerLongitude]}
                    radius={geofence.radiusMeters}
                    pathOptions={{ color: "#167c66", fillOpacity: 0.08 }}
                  >
                    <Popup>{geofence.name}</Popup>
                  </Circle>
                ))
              : null}
            {filters.showTrail && routePoints.length ? (
              <Polyline positions={compactRoute(routePoints)} pathOptions={{ color: "#d04b38", weight: 4 }} />
            ) : null}
            {filters.showMarkers
              ? filteredVehicles
                  .filter((vehicle) => vehicle.currentLatitude && vehicle.currentLongitude)
                  .map((vehicle) => (
                    <Marker
                      key={vehicle.id}
                      position={[vehicle.currentLatitude, vehicle.currentLongitude]}
                      icon={markerFor(vehicle.status)}
                      eventHandlers={{ click: () => setSelected(vehicle) }}
                    >
                      <Popup>
                        <strong>{vehicle.licensePlate}</strong>
                        <br />
                        {vehicle.assignedDriver?.name || "Unassigned"}
                      </Popup>
                    </Marker>
                  ))
              : null}
          </MapContainer>
        </section>
        <Panel title="Selected vehicle" className="map-detail">
          {selected ? (
            <div className="detail-list">
              <strong>{selected.name}</strong>
              <span>{selected.licensePlate}</span>
              <StatusBadge value={selected.status} />
              <dl>
                <dt>Driver</dt>
                <dd>{selected.assignedDriver?.name || "Unassigned"}</dd>
                <dt>Speed</dt>
                <dd><NumberValue value={selected.currentSpeedKmh} suffix=" km/h" /></dd>
                <dt>Fuel level</dt>
                <dd><NumberValue value={selected.fuelLevelPercent} suffix="%" /></dd>
                <dt>Last update</dt>
                <dd><DateValue value={selected.lastPingAt} /></dd>
                <dt>Coordinates</dt>
                <dd>{selected.currentLatitude?.toFixed(5)}, {selected.currentLongitude?.toFixed(5)}</dd>
              </dl>
              <div className="route-note">
                <Route size={17} />
                {routePoints.length} recent GPS points in trail
              </div>
            </div>
          ) : (
            <p className="muted">Select a vehicle marker.</p>
          )}
        </Panel>
      </div>
    </>
  );
}

function markerFor(status) {
  return L.divIcon({
    className: "vehicle-marker-shell",
    html: `<span class="vehicle-marker status-${String(status).toLowerCase()}"></span>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11]
  });
}

function RouteFitter({ points, selected }) {
  const map = useMap();

  useEffect(() => {
    if (points.length > 1) {
      map.fitBounds(points.map((point) => [point.latitude, point.longitude]), { padding: [38, 38] });
      return;
    }

    if (selected?.currentLatitude && selected?.currentLongitude) {
      map.panTo([selected.currentLatitude, selected.currentLongitude]);
    }
  }, [map, points, selected]);

  return null;
}

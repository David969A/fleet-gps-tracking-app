import axios from "axios";

export const tokenKey = "fleetpulse_access_token";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api"
});

api.interceptors.request.use((request) => {
  const token = localStorage.getItem(tokenKey);

  if (token) {
    request.headers.Authorization = `Bearer ${token}`;
  }

  return request;
});

function data(response) {
  return response.data.data;
}

export function readableError(error) {
  const detail = error.response?.data?.details?.[0];
  return detail?.message || error.response?.data?.error || error.message || "Request failed.";
}

export const fleetApi = {
  register: (payload) => api.post("/auth/register", payload).then(data),
  login: (payload) => api.post("/auth/login", payload).then(data),
  me: () => api.get("/auth/me").then(data),
  dashboard: (params) => api.get("/dashboard/summary", { params }).then(data),
  vehicles: (params) => api.get("/vehicles", { params }).then(data),
  vehicle: (id) => api.get(`/vehicles/${id}`).then(data),
  createVehicle: (payload) => api.post("/vehicles", payload).then(data),
  updateVehicle: (id, payload) => api.put(`/vehicles/${id}`, payload).then(data),
  deleteVehicle: (id) => api.delete(`/vehicles/${id}`),
  routeHistory: (id) => api.get(`/vehicles/${id}/route-history`).then(data),
  drivers: (params) => api.get("/drivers", { params }).then(data),
  driver: (id) => api.get(`/drivers/${id}`).then(data),
  createDriver: (payload) => api.post("/drivers", payload).then(data),
  updateDriver: (id, payload) => api.put(`/drivers/${id}`, payload).then(data),
  deleteDriver: (id) => api.delete(`/drivers/${id}`),
  devices: () => api.get("/devices").then(data),
  createDevice: (payload) => api.post("/devices", payload).then(data),
  updateDevice: (id, payload) => api.put(`/devices/${id}`, payload).then(data),
  deleteDevice: (id) => api.delete(`/devices/${id}`),
  documentsOverview: (params) => api.get("/documents/overview", { params }).then(data),
  documents: (params) => api.get("/documents", { params }).then(data),
  document: (id) => api.get(`/documents/${id}`).then(data),
  createDocument: (payload) => api.post("/documents", payload).then(data),
  updateDocument: (id, payload) => api.put(`/documents/${id}`, payload).then(data),
  deleteDocument: (id) => api.delete(`/documents/${id}`),
  trips: (params) => api.get("/trips", { params }).then(data),
  trip: (id) => api.get(`/trips/${id}`).then(data),
  jobs: (params) => api.get("/jobs", { params }).then(data),
  job: (id) => api.get(`/jobs/${id}`).then(data),
  createJob: (payload) => api.post("/jobs", payload).then(data),
  updateJob: (id, payload) => api.put(`/jobs/${id}`, payload).then(data),
  completeJob: (id) => api.put(`/jobs/${id}/complete`).then(data),
  deleteJob: (id) => api.delete(`/jobs/${id}`),
  plannedRoutes: (params) => api.get("/routes", { params }).then(data),
  plannedRoute: (id) => api.get(`/routes/${id}`).then(data),
  createPlannedRoute: (payload) => api.post("/routes", payload).then(data),
  updatePlannedRoute: (id, payload) => api.put(`/routes/${id}`, payload).then(data),
  deletePlannedRoute: (id) => api.delete(`/routes/${id}`),
  addRouteStop: (id, payload) => api.post(`/routes/${id}/stops`, payload).then(data),
  reorderRouteStops: (id, payload) => api.put(`/routes/${id}/stops/reorder`, payload).then(data),
  updateRouteStop: (id, stopId, payload) => api.put(`/routes/${id}/stops/${stopId}`, payload).then(data),
  deleteRouteStop: (id, stopId) => api.delete(`/routes/${id}/stops/${stopId}`).then(data),
  assignPlannedRoute: (id, payload) => api.put(`/routes/${id}/assign`, payload).then(data),
  startPlannedRoute: (id) => api.put(`/routes/${id}/start`).then(data),
  completePlannedRoute: (id, payload = {}) => api.put(`/routes/${id}/complete`, payload).then(data),
  geofences: () => api.get("/geofences").then(data),
  createGeofence: (payload) => api.post("/geofences", payload).then(data),
  updateGeofence: (id, payload) => api.put(`/geofences/${id}`, payload).then(data),
  deleteGeofence: (id) => api.delete(`/geofences/${id}`),
  alerts: (params) => api.get("/alerts", { params }).then(data),
  acknowledgeAlert: (id) => api.put(`/alerts/${id}/acknowledge`).then(data),
  maintenance: (params) => api.get("/maintenance", { params }).then(data),
  createMaintenance: (payload) => api.post("/maintenance", payload).then(data),
  updateMaintenance: (id, payload) => api.put(`/maintenance/${id}`, payload).then(data),
  completeMaintenance: (id) => api.put(`/maintenance/${id}/complete`).then(data),
  deleteMaintenance: (id) => api.delete(`/maintenance/${id}`),
  fuel: (params) => api.get("/fuel", { params }).then(data),
  createFuel: (payload) => api.post("/fuel", payload).then(data),
  updateFuel: (id, payload) => api.put(`/fuel/${id}`, payload).then(data),
  deleteFuel: (id) => api.delete(`/fuel/${id}`),
  expenses: (params) => api.get("/expenses", { params }).then(data),
  createExpense: (payload) => api.post("/expenses", payload).then(data),
  updateExpense: (id, payload) => api.put(`/expenses/${id}`, payload).then(data),
  deleteExpense: (id) => api.delete(`/expenses/${id}`),
  reportOverview: (params) => api.get("/reports/overview", { params }).then(data),
  financialOverview: (params) => api.get("/financials/overview", { params }).then(data),
  financialVehicles: (params) => api.get("/financials/vehicles", { params }).then(data),
  financialVehicle: (id, params) => api.get(`/financials/vehicles/${id}`, { params }).then(data),
  financialCategories: (params) => api.get("/financials/categories", { params }).then(data),
  utilizationOverview: (params) => api.get("/utilization/overview", { params }).then(data),
  utilizationVehicles: (params) => api.get("/utilization/vehicles", { params }).then(data),
  utilizationVehicle: (id, params) => api.get(`/utilization/vehicles/${id}`, { params }).then(data),
  safetyOverview: (params) => api.get("/safety/overview", { params }).then(data),
  safetyDrivers: (params) => api.get("/safety/drivers", { params }).then(data),
  safetyDriver: (id, params) => api.get(`/safety/drivers/${id}`, { params }).then(data),
  safetyEvents: (params) => api.get("/safety/events", { params }).then(data),
  safetyEvent: (id) => api.get(`/safety/events/${id}`).then(data),
  safetyVehicle: (id, params) => api.get(`/safety/vehicles/${id}`, { params }).then(data),
  settings: () => api.get("/settings").then(data),
  updateSettings: (payload) => api.put("/settings", payload).then(data)
};

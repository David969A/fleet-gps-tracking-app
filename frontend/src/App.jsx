import { lazy, Suspense } from "react";
import { Navigate, Route, BrowserRouter, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext.jsx";
import { AppLayout, ProtectedRoute, PublicLayout, RoleRoute } from "./components/layouts.jsx";
import { LoadingBlock } from "./components/ui.jsx";

const LoginPage = lazyNamed(() => import("./pages/AuthPages.jsx"), "LoginPage");
const RegisterPage = lazyNamed(() => import("./pages/AuthPages.jsx"), "RegisterPage");
const LandingPage = lazyNamed(() => import("./pages/PublicPages.jsx"), "LandingPage");
const FeaturesPage = lazyNamed(() => import("./pages/PublicPages.jsx"), "FeaturesPage");
const PricingPage = lazyNamed(() => import("./pages/PublicPages.jsx"), "PricingPage");
const AboutPage = lazyNamed(() => import("./pages/PublicPages.jsx"), "AboutPage");
const PrivacyPage = lazyNamed(() => import("./pages/PublicPages.jsx"), "PrivacyPage");
const DashboardPage = lazyNamed(() => import("./pages/DashboardPage.jsx"), "DashboardPage");
const MapPage = lazyNamed(() => import("./pages/MapPage.jsx"), "MapPage");
const UtilizationPage = lazyNamed(() => import("./pages/UtilizationPage.jsx"), "UtilizationPage");
const SafetyPage = lazyNamed(() => import("./pages/SafetyPage.jsx"), "SafetyPage");
const JobsPage = lazyNamed(() => import("./pages/DispatchPages.jsx"), "JobsPage");
const RoutesPage = lazyNamed(() => import("./pages/DispatchPages.jsx"), "RoutesPage");
const RouteDetailPage = lazyNamed(() => import("./pages/DispatchPages.jsx"), "RouteDetailPage");
const DocumentsPage = lazyNamed(() => import("./pages/DocumentsPage.jsx"), "DocumentsPage");
const VehiclesPage = lazyNamed(() => import("./pages/ManagementPages.jsx"), "VehiclesPage");
const VehicleDetailPage = lazyNamed(() => import("./pages/ManagementPages.jsx"), "VehicleDetailPage");
const DriversPage = lazyNamed(() => import("./pages/ManagementPages.jsx"), "DriversPage");
const TripsPage = lazyNamed(() => import("./pages/ManagementPages.jsx"), "TripsPage");
const TripDetailPage = lazyNamed(() => import("./pages/ManagementPages.jsx"), "TripDetailPage");
const GeofencesPage = lazyNamed(() => import("./pages/ManagementPages.jsx"), "GeofencesPage");
const AlertsPage = lazyNamed(() => import("./pages/ManagementPages.jsx"), "AlertsPage");
const MaintenancePage = lazyNamed(() => import("./pages/ManagementPages.jsx"), "MaintenancePage");
const FuelPage = lazyNamed(() => import("./pages/ManagementPages.jsx"), "FuelPage");
const FinancialsPage = lazyNamed(() => import("./pages/FinancialsPage.jsx"), "FinancialsPage");
const ReportsPage = lazyNamed(() => import("./pages/ReportsSettingsPages.jsx"), "ReportsPage");
const SettingsPage = lazyNamed(() => import("./pages/ReportsSettingsPages.jsx"), "SettingsPage");

function lazyNamed(loader, exportName) {
  return lazy(() => loader().then((module) => ({ default: module[exportName] })));
}

function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/features" element={<FeaturesPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<Navigate to="/app/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="map" element={<MapPage />} />
          <Route path="utilization" element={<UtilizationPage />} />
          <Route path="safety" element={<SafetyPage />} />
          <Route path="jobs" element={<JobsPage />} />
          <Route path="routes" element={<RoutesPage />} />
          <Route path="routes/:id" element={<RouteDetailPage />} />
          <Route path="documents" element={<DocumentsPage />} />
          <Route path="vehicles" element={<VehiclesPage />} />
          <Route path="vehicles/:id" element={<VehicleDetailPage />} />
          <Route path="drivers" element={<DriversPage />} />
          <Route path="trips" element={<TripsPage />} />
          <Route path="trips/:id" element={<TripDetailPage />} />
          <Route path="geofences" element={<GeofencesPage />} />
          <Route path="alerts" element={<AlertsPage />} />
          <Route path="maintenance" element={<MaintenancePage />} />
          <Route path="fuel" element={<FuelPage />} />
          <Route path="financials" element={<FinancialsPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route element={<RoleRoute roles={["OWNER", "ADMIN"]} />}>
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<main className="route-loading"><LoadingBlock label="Loading route..." /></main>}>
          <AppRoutes />
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

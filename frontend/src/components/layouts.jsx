import {
  Bell,
  Activity,
  ChartNoAxesColumn,
  CircleDollarSign,
  ClipboardList,
  FileText,
  Fuel,
  MapPinned,
  Menu,
  Route,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Truck,
  UserRound,
  Wrench,
  Waypoints
} from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Navigate, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { LoadingBlock } from "./ui.jsx";

const appLinks = [
  ["/app/dashboard", "Dashboard", ChartNoAxesColumn],
  ["/app/map", "Fleet Map", MapPinned],
  ["/app/utilization", "Fleet Utilization", Activity],
  ["/app/safety", "Driver Safety", ShieldAlert],
  ["/app/jobs", "Jobs", ClipboardList],
  ["/app/routes", "Route Planning", Route],
  ["/app/documents", "Fleet Documents", FileText],
  ["/app/vehicles", "Vehicles", Truck],
  ["/app/drivers", "Drivers", UserRound],
  ["/app/trips", "Trips", Waypoints],
  ["/app/geofences", "Geofences", ShieldCheck],
  ["/app/alerts", "Alerts", Bell],
  ["/app/maintenance", "Maintenance", Wrench],
  ["/app/fuel", "Fuel", Fuel],
  ["/app/financials", "Financial Analytics", CircleDollarSign],
  ["/app/reports", "Reports", CircleDollarSign],
  ["/app/settings", "Settings", Settings]
];

export function PublicLayout() {
  return (
    <div className="public-shell">
      <header className="public-nav">
        <Link className="brand" to="/">
          FleetPulse GPS
        </Link>
        <nav>
          <NavLink to="/features">Features</NavLink>
          <NavLink to="/pricing">Plans</NavLink>
          <NavLink to="/about">Purpose</NavLink>
          <NavLink to="/privacy">Privacy</NavLink>
        </nav>
        <div className="nav-actions">
          <Link className="button quiet" to="/login">
            Log in
          </Link>
          <Link className="button" to="/register">
            Create account
          </Link>
        </div>
      </header>
      <Outlet />
      <footer className="public-footer">
        <span>FleetPulse GPS</span>
        <span>Fleet visibility, cost discipline, responsible tracking.</span>
      </footer>
    </div>
  );
}

export function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main className="auth-wait">
        <LoadingBlock label="Restoring fleet session..." />
      </main>
    );
  }

  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

export function RoleRoute({ roles }) {
  const { user } = useAuth();

  return roles.includes(user?.role) ? (
    <Outlet />
  ) : (
    <section className="state-panel error">
      This page is limited to {roles.join(" or ")} roles.
    </section>
  );
}

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function signOut() {
    logout();
    navigate("/");
  }

  return (
    <div className={`app-shell ${menuOpen ? "menu-open" : ""}`}>
      <aside className="sidebar">
        <Link className="brand app-brand" to="/app/dashboard">
          FleetPulse GPS
        </Link>
        <nav>
          {appLinks.map(([to, text, Icon]) => (
            <NavLink key={to} to={to} onClick={() => setMenuOpen(false)}>
              <Icon size={18} />
              <span>{text}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-note">
          <strong>{user.organization.name}</strong>
          <span>{user.role} access</span>
        </div>
      </aside>
      <div className="app-frame">
        <header className="topbar">
          <button
            className="icon-button mobile-only"
            type="button"
            aria-label="Toggle navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Menu />
          </button>
          <div>
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
          <button className="button quiet" type="button" onClick={signOut}>
            Log out
          </button>
        </header>
        <main className="app-main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

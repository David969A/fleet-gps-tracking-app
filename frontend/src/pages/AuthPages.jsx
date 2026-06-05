import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { Notice } from "../components/ui.jsx";
import { readableError } from "../services/api.js";

export function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "admin@fleetdemo.com", password: "Admin123!" });
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) {
    return <Navigate to="/app/dashboard" replace />;
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);

    try {
      await login(form);
      navigate("/app/dashboard");
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthPage title="Log in to fleet operations" subtitle="Demo credentials are prefilled for the seeded thesis fleet.">
      <Notice notice={notice} />
      <form className="stack-form" onSubmit={submit}>
        <Field label="Email">
          <input
            type="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            required
          />
        </Field>
        <Field label="Password">
          <input
            type="password"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            required
          />
        </Field>
        <button className="button" disabled={busy}>
          {busy ? "Signing in..." : "Open dashboard"}
        </button>
      </form>
      <p>
        Need a company workspace? <Link to="/register">Create account</Link>
      </p>
    </AuthPage>
  );
}

export function RegisterPage() {
  const { register, user } = useAuth();
  const navigate = useNavigate();
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    organizationName: ""
  });

  if (user) {
    return <Navigate to="/app/dashboard" replace />;
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);

    try {
      await register(form);
      navigate("/app/dashboard");
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthPage title="Create a fleet workspace" subtitle="Registration creates an organization and owner account.">
      <Notice notice={notice} />
      <form className="stack-form" onSubmit={submit}>
        <Field label="Your name">
          <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
        </Field>
        <Field label="Company">
          <input
            value={form.organizationName}
            onChange={(event) => setForm({ ...form, organizationName: event.target.value })}
            required
          />
        </Field>
        <Field label="Email">
          <input
            type="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            required
          />
        </Field>
        <Field label="Password">
          <input
            type="password"
            minLength={8}
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            required
          />
        </Field>
        <button className="button" disabled={busy}>
          {busy ? "Creating..." : "Create account"}
        </button>
      </form>
    </AuthPage>
  );
}

function AuthPage({ title, subtitle, children }) {
  return (
    <main className="auth-page">
      <section className="auth-panel">
        <p className="eyebrow">FleetPulse GPS</p>
        <h1>{title}</h1>
        <p>{subtitle}</p>
        {children}
      </section>
    </main>
  );
}

function Field({ label, children }) {
  return (
    <label>
      <span>{label}</span>
      {children}
    </label>
  );
}


import { Link } from "react-router-dom";

export function PageTitle({ eyebrow, title, description, actions }) {
  return (
    <header className="page-title">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

export function LoadingBlock({ label = "Loading data..." }) {
  return <div className="state-panel loading">{label}</div>;
}

export function ErrorBlock({ message }) {
  return <div className="state-panel error">{message}</div>;
}

export function EmptyBlock({ message }) {
  return <div className="state-panel">{message}</div>;
}

export function Notice({ notice }) {
  return notice ? <div className={`notice ${notice.type || "success"}`}>{notice.message}</div> : null;
}

export function StatusBadge({ value }) {
  return <span className={`badge badge-${String(value || "neutral").toLowerCase()}`}>{label(value)}</span>;
}

export function Money({ value }) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "RON",
    maximumFractionDigits: 0
  }).format(value || 0);
}

export function NumberValue({ value, suffix = "" }) {
  return (
    <>
      {new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value || 0)}
      {suffix}
    </>
  );
}

export function DateValue({ value, withTime = true }) {
  if (!value) {
    return "Not set";
  }

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {})
  }).format(new Date(value));
}

export function MetricCard({ title, value, tone = "default", detail, icon: Icon }) {
  return (
    <article className={`metric-card tone-${tone}`}>
      <div className="metric-head">
        <span>{title}</span>
        {Icon ? <Icon size={18} /> : null}
      </div>
      <strong>{value}</strong>
      {detail ? <small>{detail}</small> : null}
    </article>
  );
}

export function Panel({ title, children, action, className = "" }) {
  return (
    <section className={`panel ${className}`}>
      {title ? (
        <header className="panel-head">
          <h2>{title}</h2>
          {action}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function RowLink({ to, children }) {
  return (
    <Link className="row-link" to={to}>
      {children}
    </Link>
  );
}

export function label(value) {
  return String(value || "")
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function compactRoute(points = []) {
  return points.map((point) => [point.latitude, point.longitude]);
}


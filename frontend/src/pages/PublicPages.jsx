import { ArrowRight, BarChart3, Fuel, MapPinned, ShieldCheck, Wrench } from "lucide-react";
import { Link } from "react-router-dom";

const benefits = [
  ["Live fleet visibility", MapPinned, "Track operational status, route trails, drivers, and device freshness."],
  ["Cost monitoring", Fuel, "Connect distance, fuel receipts, and maintenance spend to vehicle decisions."],
  ["Preventive maintenance", Wrench, "Surface due services before downtime eats into delivery capacity."],
  ["Economic reports", BarChart3, "Read cost per kilometer, utilization, activity, and expense distribution."]
];

export function LandingPage() {
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">GPS fleet operations for SMEs</p>
          <h1>FleetPulse GPS</h1>
          <p>
            Application for monitoring vehicle fleets through live GPS tracking, cost discipline, and
            business reports built for dispatch and management decisions.
          </p>
          <div className="hero-actions">
            <Link className="button" to="/register">
              Create Account <ArrowRight size={17} />
            </Link>
            <Link className="button quiet light" to="/login">
              View Demo
            </Link>
          </div>
        </div>
      </section>
      <section className="landing-band">
        <div className="audience-line">
          <span>Delivery businesses</span>
          <span>Logistics fleets</span>
          <span>Field service teams</span>
          <span>Rental operations</span>
          <span>Multi-vehicle owners</span>
        </div>
        <div className="benefit-grid">
          {benefits.map(([title, Icon, text]) => (
            <article className="feature-tile" key={title}>
              <Icon />
              <h2>{title}</h2>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

export function FeaturesPage() {
  return (
    <PublicPage
      title="Real fleet control"
      intro="The MVP joins GPS telemetry with economic workflows so managers can see motion and understand its operating cost."
      columns={[
        ["Real-time tracking", "Telemetry pings update map markers and route trails through Socket.IO."],
        ["Vehicle management", "Vehicles, assigned drivers, tracker devices, live state, and route history live together."],
        ["Alerts and geofencing", "Circular geofences, speed, low-fuel, offline, and maintenance events guide attention."],
        ["Fuel and maintenance", "Receipts and service tasks feed cost trends and upcoming work."],
        ["Economic reporting", "Distance, expenses, operating cost, utilization, and cost per km support decisions."],
        ["Privacy-aware roles", "Organization roles keep GPS data inside legitimate operational access."]
      ]}
    />
  );
}

export function PricingPage() {
  return (
    <main className="marketing-page">
      <MarketingHeader
        title="Plans for the fleet stage you are in"
        intro="Presentational thesis tiers show how the product can scale from a small dispatch desk to a transport operation."
      />
      <div className="pricing-grid">
        {[
          ["Starter", "Up to 10 vehicles", "Live map, vehicle records, fuel entries, basic alerts"],
          ["Business", "Up to 75 vehicles", "Reports, geofences, maintenance planning, driver workflows"],
          ["Enterprise", "Custom fleet size", "Retention policy, integrations, advanced analytics, support"]
        ].map(([name, size, text]) => (
          <article className="plan" key={name}>
            <h2>{name}</h2>
            <strong>{size}</strong>
            <p>{text}</p>
            <Link className="button quiet" to="/register">
              Start demo
            </Link>
          </article>
        ))}
      </div>
    </main>
  );
}

export function AboutPage() {
  return (
    <PublicPage
      title="Project purpose"
      intro="FleetPulse GPS digitizes fleet operations for an Economics bachelor thesis: operational data becomes management information."
      columns={[
        ["Operational efficiency", "Dispatchers spend less time guessing which vehicle can serve the next task."],
        ["Decision support", "Costs and utilization expose expensive or underused assets."],
        ["Technology bridge", "Tracker devices, simulated telemetry, APIs, maps, and PostgreSQL form the working system."],
        ["Business impact", "Preventive service and fuel visibility reduce wasted time, avoidable spend, and downtime."]
      ]}
    />
  );
}

export function PrivacyPage() {
  return (
    <PublicPage
      title="Privacy and data responsibility"
      intro="GPS data is powerful operational data. The product treats it as organization-scoped information with role-limited access."
      columns={[
        ["Legitimate tracking", "Admins should track vehicles for authorized fleet operations and communicate policy clearly."],
        ["Limited access", "Viewer, dispatcher, manager, admin, and owner roles restrict what users can change."],
        ["Retention awareness", "Organization settings define how long detailed GPS points should remain available."],
        ["No public exposure", "Live locations, routes, alerts, and reports require authenticated organization access."]
      ]}
    />
  );
}

function PublicPage({ title, intro, columns }) {
  return (
    <main className="marketing-page">
      <MarketingHeader title={title} intro={intro} />
      <div className="copy-grid">
        {columns.map(([heading, text]) => (
          <article key={heading}>
            <ShieldCheck size={20} />
            <h2>{heading}</h2>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </main>
  );
}

function MarketingHeader({ title, intro }) {
  return (
    <header className="marketing-head">
      <p className="eyebrow">FleetPulse GPS</p>
      <h1>{title}</h1>
      <p>{intro}</p>
    </header>
  );
}


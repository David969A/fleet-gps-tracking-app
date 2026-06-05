import { FileText, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import {
  DateValue,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  MetricCard,
  Notice,
  NumberValue,
  PageTitle,
  Panel,
  StatusBadge,
  label
} from "../components/ui.jsx";
import { fleetApi, readableError } from "../services/api.js";

const documentTypes = [
  "INSURANCE",
  "TECHNICAL_INSPECTION",
  "REGISTRATION",
  "ROAD_TAX",
  "LEASING_CONTRACT",
  "WARRANTY",
  "OTHER"
];

const documentStatuses = ["ACTIVE", "EXPIRING_SOON", "EXPIRED"];

function blankDocument(vehicleId = "") {
  const expirationDate = new Date();
  expirationDate.setFullYear(expirationDate.getFullYear() + 1);

  return {
    vehicleId,
    documentType: "INSURANCE",
    title: "",
    documentNumber: "",
    issueDate: "",
    expirationDate: expirationDate.toISOString().slice(0, 10),
    notes: ""
  };
}

export function DocumentsPage() {
  const { canWrite } = useAuth();
  const [searchParams] = useSearchParams();
  const initialVehicleId = searchParams.get("vehicleId") || "";
  const [overview, setOverview] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [filters, setFilters] = useState({
    vehicleId: initialVehicleId,
    documentType: "",
    status: "",
    startDate: "",
    endDate: ""
  });
  const [form, setForm] = useState(blankDocument(initialVehicleId));
  const [editingId, setEditingId] = useState("");
  const [notice, setNotice] = useState(null);
  const [state, setState] = useState({ loading: true, error: "" });

  const params = useMemo(() => cleanDocumentFilters(filters), [filters]);

  const refresh = useCallback(() => {
    setState({ loading: true, error: "" });
    Promise.all([fleetApi.documentsOverview(params), fleetApi.documents(params), fleetApi.vehicles()])
      .then(([overviewData, documentRows, vehicleRows]) => {
        setOverview(overviewData);
        setDocuments(documentRows);
        setVehicles(vehicleRows);
        setForm((current) => ({ ...current, vehicleId: current.vehicleId || vehicleRows[0]?.id || "" }));
      })
      .catch((error) => setState({ loading: false, error: readableError(error) }))
      .finally(() => setState((current) => ({ ...current, loading: false })));
  }, [params]);

  useEffect(() => refresh(), [refresh]);

  async function submit(event) {
    event.preventDefault();
    const payload = {
      vehicleId: form.vehicleId,
      documentType: form.documentType,
      title: form.title,
      documentNumber: form.documentNumber || null,
      issueDate: form.issueDate ? dateInputToIso(form.issueDate) : null,
      expirationDate: dateInputToIso(form.expirationDate),
      notes: form.notes || null
    };

    try {
      if (editingId) await fleetApi.updateDocument(editingId, payload);
      else await fleetApi.createDocument(payload);
      setNotice({ message: editingId ? "Document updated." : "Document created." });
      setEditingId("");
      setForm(blankDocument(filters.vehicleId || vehicles[0]?.id || ""));
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  function edit(document) {
    setEditingId(document.id);
    setForm({
      vehicleId: document.vehicleId,
      documentType: document.documentType,
      title: document.title,
      documentNumber: document.documentNumber || "",
      issueDate: document.issueDate ? asDateInput(document.issueDate) : "",
      expirationDate: asDateInput(document.expirationDate),
      notes: document.notes || ""
    });
  }

  async function remove(id) {
    try {
      await fleetApi.deleteDocument(id);
      setNotice({ message: "Document deleted." });
      refresh();
    } catch (error) {
      setNotice({ type: "error", message: readableError(error) });
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Fleet Documents & Expiration Management"
        title="Fleet documents"
        description="Track insurance, inspections, registration, taxes, leasing contracts, warranties, and administrative compliance risks."
      />
      <Notice notice={notice} />
      <Panel title="Document filters">
        <div className="toolbar report-filters">
          <select value={filters.vehicleId} onChange={(event) => setFilters({ ...filters, vehicleId: event.target.value })}>
            <option value="">All vehicles</option>
            {vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.licensePlate}</option>)}
          </select>
          <select value={filters.documentType} onChange={(event) => setFilters({ ...filters, documentType: event.target.value })}>
            <option value="">All document types</option>
            {documentTypes.map((type) => <option value={type} key={type}>{label(type)}</option>)}
          </select>
          <select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
            <option value="">All statuses</option>
            {documentStatuses.map((status) => <option value={status} key={status}>{label(status)}</option>)}
          </select>
          <input type="date" value={filters.startDate} onChange={(event) => setFilters({ ...filters, startDate: event.target.value })} />
          <input type="date" value={filters.endDate} onChange={(event) => setFilters({ ...filters, endDate: event.target.value })} />
        </div>
      </Panel>
      {state.error ? <ErrorBlock message={state.error} /> : null}
      {state.loading || !overview ? (
        <LoadingBlock label="Checking document compliance..." />
      ) : (
        <>
          <div className="metric-grid">
            <MetricCard title="Active documents" value={overview.metrics.activeDocuments} icon={FileText} tone="good" />
            <MetricCard title="Expiring soon" value={overview.metrics.expiringSoon} icon={FileText} tone="warn" />
            <MetricCard title="Expired documents" value={overview.metrics.expiredDocuments} icon={FileText} tone="risk" />
            <MetricCard title="Vehicles with issues" value={overview.metrics.vehiclesWithComplianceIssues} icon={FileText} tone="cost" />
            <MetricCard title="Compliance rate" value={<NumberValue value={overview.metrics.complianceRate} suffix="%" />} detail={`${overview.thresholdDays} day warning threshold`} tone="accent" />
          </div>
          <div className="management-grid">
            <Panel title="Document register" className="wide-panel">
              <DocumentsTable rows={documents} canWrite={canWrite} edit={edit} remove={remove} />
            </Panel>
            {canWrite ? (
              <Panel title={editingId ? "Edit document" : "Create document"}>
                <form className="form-grid" onSubmit={submit}>
                  <label>
                    <span>Vehicle</span>
                    <select value={form.vehicleId} onChange={(event) => setForm({ ...form, vehicleId: event.target.value })} required>
                      <option value="">Choose vehicle</option>
                      {vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.licensePlate} / {vehicle.name}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>Document type</span>
                    <select value={form.documentType} onChange={(event) => setForm({ ...form, documentType: event.target.value })}>
                      {documentTypes.map((type) => <option value={type} key={type}>{label(type)}</option>)}
                    </select>
                  </label>
                  <TextInput label="Title" value={form.title} onChange={(title) => setForm({ ...form, title })} required />
                  <TextInput label="Document number" value={form.documentNumber} onChange={(documentNumber) => setForm({ ...form, documentNumber })} />
                  <TextInput label="Issue date" type="date" value={form.issueDate} onChange={(issueDate) => setForm({ ...form, issueDate })} />
                  <TextInput label="Expiration date" type="date" value={form.expirationDate} onChange={(expirationDate) => setForm({ ...form, expirationDate })} required />
                  <label className="span-all">
                    <span>Notes</span>
                    <textarea rows="3" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
                  </label>
                  <div className="form-actions">
                    <button className="button"><Plus size={16} /> {editingId ? "Save document" : "Create document"}</button>
                    {editingId ? <button type="button" className="button quiet" onClick={() => { setEditingId(""); setForm(blankDocument(filters.vehicleId)); }}>Cancel</button> : null}
                  </div>
                </form>
              </Panel>
            ) : null}
            <Panel title="Most urgent expirations" className="span-all">
              <DocumentsTable rows={overview.upcoming} canWrite={false} empty="No upcoming document risks." />
            </Panel>
          </div>
        </>
      )}
    </>
  );
}

function DocumentsTable({ rows, canWrite, edit, remove, empty = "No documents match this filter." }) {
  if (!rows.length) return <EmptyBlock message={empty} />;

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Vehicle</th>
            <th>Document</th>
            <th>Type</th>
            <th>Number</th>
            <th>Expiration</th>
            <th>Days</th>
            <th>Status</th>
            {canWrite ? <th></th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((document) => (
            <tr key={document.id}>
              <td><Link className="row-link" to={`/app/vehicles/${document.vehicleId}`}>{document.vehicle?.licensePlate || "Vehicle"}</Link></td>
              <td><strong>{document.title}</strong></td>
              <td>{label(document.documentType)}</td>
              <td>{document.documentNumber || "Not set"}</td>
              <td><DateValue value={document.expirationDate} withTime={false} /></td>
              <td>{document.daysUntilExpiration}</td>
              <td><StatusBadge value={document.status} /></td>
              {canWrite ? (
                <td>
                  <div className="table-actions">
                    <button className="button compact quiet" onClick={() => edit(document)}>Edit</button>
                    <button className="icon-button" title="Delete document" onClick={() => remove(document.id)}><Trash2 size={16} /></button>
                  </div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TextInput({ label: inputLabel, value, onChange, type = "text", ...props }) {
  return <label><span>{inputLabel}</span><input type={type} value={value} onChange={(event) => onChange(event.target.value)} {...props} /></label>;
}

function cleanDocumentFilters(filters) {
  return Object.fromEntries(
    Object.entries(filters)
      .filter(([, value]) => value)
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

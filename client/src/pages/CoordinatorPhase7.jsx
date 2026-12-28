import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { PageHeading, Phase6Error, StatusBadge } from '../components/phase6/Phase6Ui.jsx';
import { ConfirmAction, DataState, Field, ListPage, ScopeNav, SearchField, SelectField, Table } from '../components/phase7/Phase7Ui.jsx';
import { usePhase7Mutation, usePhase7Resource } from '../hooks/usePhase7.js';
import { scopePath } from '../utils/phase7.js';
import { CoordinatorAnalytics } from './CoordinatorAnalytics.jsx';

export function CoordinatorScopeGate({ children, institutionId: supplied }) {
  const { institutionId: param } = useParams();
  const institutionId = supplied ?? param;
  const institutions = usePhase7Resource('/coordinator/institutions?limit=25', { reconcile: true, interval: 15000 });
  return <DataState resource={institutions}>{({ items }) => items.some((item) => item.id === institutionId)
    ? children : <section className="page-container phase6-page p7-page"><PageHeading title="Institution unavailable" description="Check your current coordinator assignments." /><p className="auth-message auth-error" role="alert">This institution is unavailable to your account.</p>
      <Link className="problem-button" to="/coordinator/dashboard">Choose an institution</Link></section>}</DataState>;
}

export function CoordinatorDashboard() {
  const [params, setParams] = useSearchParams();
  const institutionId = params.get('institutionId') ?? '';
  const [search, setSearch] = useState('');
  return <div className="page-container phase6-page p7-page">
    <PageHeading title="Placement coordinator dashboard" description="Choose an assigned institution to manage students, batches and assessments." />
    <section className="problem-panel p7-section">
      <SearchField name="Search assigned institutions" value={search} onChange={setSearch} />
      <ListPage key={search} url="/coordinator/institutions" filters={{ search: search.trim().length >= 2 ? search.trim() : '' }} empty="No assigned active institutions. Contact an administrator.">
        {(items) => <div className="p7-tabs">{items.map((item) =>
          <button key={item.id} type="button" aria-pressed={item.id === institutionId} onClick={() => setParams({ institutionId: item.id })}>{item.name}</button>)}</div>}
      </ListPage>
    </section>
    {institutionId && <CoordinatorScopeGate key={institutionId} institutionId={institutionId}><section className="p7-section"><ScopeNav institutionId={institutionId} />
      <CoordinatorAnalytics institutionId={institutionId} /></section></CoordinatorScopeGate>}
  </div>;
}

export function CoordinatorBatches() {
  const { institutionId } = useParams();
  const base = scopePath('coordinator', institutionId);
  const [filters, setFilters] = useState({ search: '', status: '', department: '', graduationYear: '' });
  const [revision, setRevision] = useState(0);
  const [creating, setCreating] = useState(false);
  const change = (key) => (value) => setFilters((old) => ({ ...old, [key]: value }));
  const query = { ...filters, search: filters.search.trim().length >= 2 ? filters.search.trim() : '' };
  return <div className="page-container phase6-page p7-page">
    <ScopeNav institutionId={institutionId} /><PageHeading title="Batches" description="Organize approved institutional students."><button className="button-primary" onClick={() => setCreating(!creating)}>{creating ? 'Close form' : 'Create batch'}</button></PageHeading>
    {creating && <BatchForm base={base} onDone={() => { setCreating(false); setRevision((n) => n + 1); }} />}
    <div className="problem-panel p7-grid">
      <SearchField value={filters.search} onChange={change('search')} />
      <SelectField name="Status" value={filters.status} onChange={change('status')} empty="All" options={['active', 'archived']} />
      <Field name="Department"><input value={filters.department} onChange={(event) => change('department')(event.target.value)} /></Field>
      <Field name="Graduation year"><input type="number" min={1900} max={2100} value={filters.graduationYear} onChange={(event) => change('graduationYear')(event.target.value)} /></Field>
    </div>
    <ListPage key={JSON.stringify([query, revision])} url={`${base}/batches`} filters={query} empty="No matching batches.">
      {(items) => <Table caption="Institutional batches" rows={items} columns={[
        ['Batch', (row) => <Link className="problem-title-link" to={`${base}/batches/${row.id}`}>{row.name}</Link>],
        ['Status', (row) => <StatusBadge value={row.status} />], ['Department', (row) => row.department ?? '—'],
        ['Graduation', (row) => row.graduationYear ?? '—'], ['Students', (row) => row.studentCount],
      ]} />}
    </ListPage>
  </div>;
}
function BatchForm({ base, batch, onDone }) {
  const [form, setForm] = useState({ name: batch?.name ?? '', description: batch?.description ?? '', department: batch?.department ?? '',
    academicYear: batch?.academicYear ?? '', graduationYear: batch?.graduationYear ?? '' });
  const mutation = usePhase7Mutation();
  const input = (key, name, type = 'text', required = false) => <Field name={name}><input required={required} type={type} value={form[key]} onChange={(event) => setForm((old) => ({ ...old, [key]: event.target.value }))} /></Field>;
  return <form className="problem-panel p7-form" onSubmit={(event) => {
    event.preventDefault();
    const body = { name: form.name.trim(), description: form.description,
      ...(form.department || batch ? { department: form.department.trim() || null } : {}),
      ...(form.academicYear || batch ? { academicYear: form.academicYear.trim() || null } : {}),
      ...(form.graduationYear || batch ? { graduationYear: form.graduationYear ? Number(form.graduationYear) : null } : {}),
      ...(batch && { version: batch.version }) };
    void mutation.submit(batch ? 'patch' : 'post', `${base}/batches${batch ? `/${batch.id}` : ''}`, body, onDone);
  }}>
    <h2>{batch ? 'Edit batch' : 'New batch'}</h2>
    {input('name', 'Batch name', 'text', true)}{input('description', 'Description')}{input('department', 'Department')}{input('academicYear', 'Academic year (YYYY-YYYY)')}{input('graduationYear', 'Graduation year', 'number')}
    <Phase6Error error={mutation.error} localized reload={onDone} /><button className="button-primary" disabled={mutation.pending || mutation.waiting}>{batch ? 'Save changes' : 'Create batch'}</button>
  </form>;
}
export function CoordinatorBatchDetail() {
  const { institutionId, batchId } = useParams();
  const base = scopePath('coordinator', institutionId);
  const resource = usePhase7Resource(`${base}/batches/${batchId}`);
  return <div className="page-container phase6-page p7-page"><ScopeNav institutionId={institutionId} /><Link className="problem-title-link" to={`${base}/batches`}>← Batches</Link>
    <DataState resource={resource}>{({ batch }) => <BatchDetails key={batch.version} batch={batch} base={base} refresh={resource.retry} />}</DataState>
  </div>;
}
function BatchDetails({ batch, base, refresh }) {
  const [edit, setEdit] = useState(false);
  const [action, setAction] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [addSearch, setAddSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const url = `${base}/batches/${batch.id}`;
  const active = batch.status === 'active';
  return <>
    <PageHeading title={batch.name} description={batch.description} />
    <div className="problem-panel p7-section"><StatusBadge value={batch.status} /><p>{batch.department ?? 'No department'} · {batch.academicYear ?? 'No academic year'} · {batch.studentCount} students</p>
      {active && <Link className="problem-button" to={`/coordinator/dashboard?institutionId=${batch.institutionId}&batchId=${batch.id}`}>View batch analytics</Link>}
      {active && <div className="p6-actions"><button className="problem-button" onClick={() => setEdit(!edit)}>Edit batch</button>
        <button className="problem-button" onClick={() => setAction({ title: 'Archive batch', description: 'Archive this batch and end its active memberships.', method: 'patch', url, body: { version: batch.version, status: 'archived' }, reason: true })}>Archive batch</button></div>}
    </div>
    {edit && active && <BatchForm base={base} batch={batch} onDone={refresh} />}
    <section className="problem-panel p7-section"><h2>Batch students</h2>
      <div className="p7-grid"><SearchField value={search} onChange={setSearch} /><SelectField name="Membership status" value={status} onChange={setStatus} empty="All" options={['active', 'removed']} /></div>
      <ListPage key={JSON.stringify([search, status, batch.version])} url={`${url}/students`} filters={{ status, search: search.trim().length >= 2 ? search.trim() : '' }}>
        {(items) => <Table caption="Batch students" rows={items} columns={[
          ['Student', (row) => row.displayName], ['Status', (row) => <StatusBadge value={row.status} />],
          ['Action', (row) => active && row.status === 'active' ? <button className="problem-button" onClick={() => setAction({ title: 'Remove student', description: `Remove ${row.displayName} from this batch?`, method: 'patch', url: `${url}/students/${row.studentId}`, body: { version: row.version, status: 'removed' } })}>Remove</button> : '—'],
        ]} />}
      </ListPage>
      {active && <button className="problem-button" onClick={() => setAdding(!adding)}>{adding ? 'Close student picker' : 'Add approved student'}</button>}
      {active && adding && <><SearchField name="Search approved students" value={addSearch} onChange={setAddSearch} />
        <ListPage key={addSearch} url={`${base}/students`} filters={{ search: addSearch.trim().length >= 2 ? addSearch.trim() : '' }}>
          {(items) => <Table caption="Approved students" rows={items} columns={[
            ['Student', (row) => row.displayName], ['Action', (row) => <button className="problem-button" disabled={row.batches.some((item) => item.id === batch.id)}
              onClick={() => setAction({ title: 'Add student', description: `Add ${row.displayName} to this batch?`, url: `${url}/students`, body: { studentId: row.studentId } })}>Add</button>],
          ]} />}
        </ListPage></>}
    </section>
    {action && <ConfirmAction action={action} onClose={() => setAction(null)} onDone={() => { setAction(null); refresh(); }} />}
  </>;
}
export function CoordinatorStudents() {
  const { institutionId } = useParams();
  const base = scopePath('coordinator', institutionId);
  const [search, setSearch] = useState('');
  const [batchId, setBatchId] = useState('');
  const batches = usePhase7Resource(`${base}/batches?status=active&limit=25`);
  return <div className="page-container phase6-page p7-page"><ScopeNav institutionId={institutionId} />
    <PageHeading title="Approved students" description="View current approved institutional students and their analytics." />
    <div className="problem-panel p7-grid"><SearchField value={search} onChange={setSearch} />
      <SelectField name="Batch" value={batchId} onChange={setBatchId} empty="All students" options={(batches.data?.items ?? []).map((row) => ({ value: row.id, label: row.name }))} /></div>
    <Phase6Error error={batches.error} localized retry={batches.retry} />
    <ListPage key={JSON.stringify([search, batchId])} url={`${base}/students`} filters={{ search: search.trim().length >= 2 ? search.trim() : '', batchId }}>
      {(items) => <Table caption="Approved students" rows={items} columns={[
        ['Student', (row) => <Link className="problem-title-link" to={`${base}/students/${row.studentId}`}>{row.displayName}</Link>],
        ['Batches', (row) => row.batches.map((batch) => batch.name).join(', ') || 'No batches'], ['Status', (row) => <StatusBadge value={row.membershipStatus} />],
      ]} />}
    </ListPage>
  </div>;
}
export function CoordinatorStudentDetail() {
  const { institutionId, studentId } = useParams();
  return <div className="page-container phase6-page p7-page"><ScopeNav institutionId={institutionId} />
    <Link className="problem-title-link" to={`${scopePath('coordinator', institutionId)}/students`}>← Approved students</Link>
    <CoordinatorAnalytics institutionId={institutionId} studentId={studentId} />
  </div>;
}

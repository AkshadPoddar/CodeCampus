import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeading, Phase6Error, StatusBadge } from '../components/phase6/Phase6Ui.jsx';
import { ConfirmAction, DataState, Field, ListPage, ScopeNav, SearchField, SelectField, Table } from '../components/phase7/Phase7Ui.jsx';
import { usePhase7Mutation, usePhase7Resource } from '../hooks/usePhase7.js';
import { istDate, istInstant, membershipActions, scopePath, withQuery } from '../utils/phase7.js';
import { label } from '../utils/phase6.js';
import { StaffAssessmentList } from './StaffAssessmentList.jsx';

export function AdminInstitutions() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [create, setCreate] = useState(false);
  const [revision, setRevision] = useState(0);
  return <div className="page-container phase6-page p7-page">
    <PageHeading title="Institutions" description="Manage verified institutional records, relationships and assessment oversight.">
      <button className="button-primary" onClick={() => setCreate(!create)}>{create ? 'Close form' : 'Create institution'}</button>
    </PageHeading>
    {create && <InstitutionForm onDone={() => { setCreate(false); setRevision((n) => n + 1); }} />}
    <div className="problem-panel p7-grid"><SearchField value={search} onChange={setSearch} />
      <SelectField name="Institution status" value={status} onChange={setStatus} empty="All statuses" options={['active', 'suspended']} /></div>
    <ListPage key={JSON.stringify([search, status, revision])} url="/admin/institutions" filters={{ search: search.trim().length >= 2 ? search.trim() : '', status }}>
      {(items) => <Table caption="Institutions" rows={items} columns={[
        ['Institution', (row) => <Link className="problem-title-link" to={scopePath('admin', row.id)}>{row.name}</Link>],
        ['Reference', (row) => row.reference], ['AISHE code', (row) => row.aisheCode ?? '—'], ['Status', (row) => <StatusBadge value={row.status} />],
      ]} />}
    </ListPage>
  </div>;
}
function InstitutionForm({ institution, onDone }) {
  const [form, setForm] = useState({ name: institution?.name ?? '', reference: institution?.reference ?? '', aisheCode: institution?.aisheCode ?? '',
    description: institution?.description ?? '', verificationNote: '' });
  const mutation = usePhase7Mutation();
  const input = (key, name, required = false) => <Field name={name}><input required={required} value={form[key]} onChange={(event) => setForm((old) => ({ ...old, [key]: event.target.value }))} /></Field>;
  return <form className="problem-panel p7-form" onSubmit={(event) => {
    event.preventDefault();
    const body = { name: form.name.trim(), description: form.description,
      ...(institution ? { version: institution.version, aisheCode: form.aisheCode.trim() || null } : { reference: form.reference.trim(), ...(form.aisheCode && { aisheCode: form.aisheCode.trim() }) }),
      ...(form.verificationNote.trim() && { verificationNote: form.verificationNote.trim() }) };
    void mutation.submit(institution ? 'patch' : 'post', institution ? scopePath('admin', institution.id) : '/admin/institutions', body, onDone);
  }}>
    <h2>{institution ? 'Edit institution' : 'New institution'}</h2>
    {input('name', 'Institution name', true)}{!institution && input('reference', 'Institution reference (lowercase, hyphenated)', true)}
    {input('aisheCode', 'AISHE code')}{input('description', 'Description')}{input('verificationNote', 'Verification note', !institution)}
    <Phase6Error error={mutation.error} localized reload={onDone} /><button className="button-primary" disabled={mutation.pending || mutation.waiting}>{institution ? 'Save changes' : 'Create institution'}</button>
  </form>;
}
export function AdminInstitutionDetail() {
  const { institutionId } = useParams();
  const base = scopePath('admin', institutionId);
  const resource = usePhase7Resource(base);
  return <div className="page-container phase6-page p7-page"><ScopeNav role="admin" institutionId={institutionId} />
    <DataState resource={resource}>{({ institution }) => <InstitutionDetails key={institution.version} institution={institution} base={base} refresh={resource.retry} />}</DataState>
  </div>;
}
function InstitutionDetails({ institution, base, refresh }) {
  const [tab, setTab] = useState('coordinators');
  const [edit, setEdit] = useState(false);
  const [action, setAction] = useState(null);
  return <>
    <PageHeading title={institution.name} description={institution.description} />
    <section className="problem-panel p7-section"><StatusBadge value={institution.status} /><p>Reference: {institution.reference} · AISHE: {institution.aisheCode ?? 'Unavailable'}</p>
      <div className="p6-actions"><button className="problem-button" onClick={() => setEdit(!edit)}>Edit institution</button>
        <button className="problem-button" onClick={() => {
          const status = institution.status === 'active' ? 'suspended' : 'active';
          setAction({ title: status === 'suspended' ? 'Suspend institution' : 'Reactivate institution', description: 'Change the institutional access status.', method: 'patch', url: base, body: { version: institution.version, status }, reason: true });
        }}>{institution.status === 'active' ? 'Suspend institution' : 'Reactivate institution'}</button></div>
    </section>
    {edit && <InstitutionForm institution={institution} onDone={refresh} />}
    <nav className="p7-tabs" aria-label="Institution administration">{['coordinators', 'memberships', 'activity', 'assessments'].map((name) =>
      <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}>{label(name)}</button>)}</nav>
    {['coordinators', 'memberships'].includes(tab) && <Relationships key={tab} base={base} type={tab} />}
    {tab === 'activity' && <Activity base={base} />}
    {tab === 'assessments' && <StaffAssessmentList role="admin" institutionId={institution.id} />}
    {action && <ConfirmAction action={action} onClose={() => setAction(null)} onDone={() => { setAction(null); refresh(); }} />}
  </>;
}
function Relationships({ base, type }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [revision, setRevision] = useState(0);
  const [action, setAction] = useState(null);
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const mutation = usePhase7Mutation();
  const coordinators = type === 'coordinators';
  return <section className="problem-panel p7-section"><h2>{coordinators ? 'Coordinator assignments' : 'Student memberships'}</h2>
    {coordinators && <form className="p7-form" onSubmit={(event) => {
      event.preventDefault();
      void mutation.submit('post', `${base}/coordinators`, { email: email.trim(), reason: reason.trim() }, () => { setEmail(''); setReason(''); setRevision((n) => n + 1); });
    }}>
      <Field name="Coordinator email"><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
      <Field name="Assignment reason"><textarea required value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} /></Field>
      <Phase6Error error={mutation.error} localized /><button className="button-primary" disabled={mutation.pending || mutation.waiting}>Assign coordinator</button>
    </form>}
    <div className="p7-grid"><SearchField value={search} onChange={setSearch} /><SelectField name="Relationship status" value={status} onChange={setStatus} empty="All" options={coordinators ? ['approved', 'revoked'] : ['pending', 'approved', 'rejected', 'revoked']} /></div>
    <ListPage key={JSON.stringify([search, status, revision])} url={`${base}/${type}`} filters={{ status, search: search.trim().length >= 2 ? search.trim() : '' }}>
      {(items) => <Table caption={coordinators ? 'Assigned coordinators' : 'Student membership requests'} rows={items} columns={[
        ['Name', (row) => row.displayName], ['Email', (row) => row.email ?? '—'], ['Status', (row) => <StatusBadge value={row.status} />],
        ['Action', (row) => <div className="p6-actions">{membershipActions(row.status, coordinators).map((next) =>
          <button key={next} className="problem-button" onClick={() => setAction({ title: `${next === 'approved' ? 'Approve' : next === 'revoked' ? 'Revoke' : 'Reject'} ${row.displayName}`, description: 'Change this institutional relationship with an audit reason.', method: 'patch', url: `${base}/${type}/${coordinators ? row.userId : row.id}`, body: { version: row.version, status: next }, reason: true })}>
            {next === 'approved' ? 'Approve' : next === 'revoked' ? 'Revoke' : 'Reject'}</button>)}</div>],
      ]} />}
    </ListPage>
    {action && <ConfirmAction action={action} onClose={() => setAction(null)} onDone={() => { setAction(null); setRevision((n) => n + 1); }} />}
  </section>;
}
function Activity({ base }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const filters = { from: istInstant(from), to: istInstant(to) };
  const resource = usePhase7Resource(withQuery(`${base}/activity`, filters));
  return <section className="problem-panel p7-section"><h2>Institutional activity</h2>
    <div className="p7-grid"><Field name="From (IST)"><input type="datetime-local" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
      <Field name="To (IST)"><input type="datetime-local" value={to} onChange={(event) => setTo(event.target.value)} /></Field></div>
    <DataState resource={resource}>{(data) => <dl className="p7-metrics">
      <div><dt>Approved students</dt><dd>{data.approvedStudentCount}</dd></div><div><dt>Coordinators</dt><dd>{data.coordinatorCount}</dd></div>
      <div><dt>Active batches</dt><dd>{data.activeBatchCount}</dd></div>
      {Object.entries(data.assessmentCounts ?? {}).map(([name, value]) => <div key={name}><dt>{label(name)}</dt><dd>{value}</dd></div>)}</dl>}</DataState>
    <ListPage key={JSON.stringify(filters)} url={`${base}/audit`} filters={filters}>{(items) => <Table caption="Institutional audit events" rows={items} columns={[
      ['Action', (row) => label(row.action)], ['Time (IST)', (row) => istDate(row.createdAt)], ['Actor role', (row) => label(row.actorRole)],
      ['Changed fields', (row) => row.changedFields?.join(', ') || '—'],
    ]} />}</ListPage>
  </section>;
}

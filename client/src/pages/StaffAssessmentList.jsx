import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeading, StatusBadge } from '../components/phase6/Phase6Ui.jsx';
import { Field, ListPage, ScopeNav, SearchField, SelectField, Table } from '../components/phase7/Phase7Ui.jsx';
import { istDate, istInstant, scopePath } from '../utils/phase7.js';
import { label } from '../utils/phase6.js';

export function StaffAssessmentList({ role = 'coordinator', institutionId: supplied }) {
  const { institutionId: param } = useParams();
  const institutionId = supplied ?? param;
  const base = scopePath(role, institutionId);
  const [filters, setFilters] = useState({ search: '', status: '', type: '', availability: '', from: '', to: '' });
  const change = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));
  const query = { ...filters, search: filters.search.trim().length >= 2 ? filters.search.trim() : '', from: istInstant(filters.from), to: istInstant(filters.to) };
  return <section className="p7-section">
    <PageHeading title="Assessments" description="Manage institutional assessment records and results.">
      {role === 'coordinator' && <Link className="button-primary" to={`${base}/assessments/new`}>Create assessment</Link>}
    </PageHeading>
    <div className="problem-panel p7-grid">
      <SearchField value={filters.search} onChange={change('search')} />
      <SelectField name="Status" value={filters.status} onChange={change('status')} empty="All statuses" options={['draft', 'published', 'cancelled', 'archived']} />
      <SelectField name="Type" value={filters.type} onChange={change('type')} empty="All types" options={['timed-assessment', 'private-contest']} />
      <SelectField name="Availability" value={filters.availability} onChange={change('availability')} empty="All" options={['hidden', 'upcoming', 'available', 'closed', 'cancelled', 'archived']} />
      <Field name="Starts from (IST)"><input type="datetime-local" value={filters.from} onChange={(event) => change('from')(event.target.value)} /></Field>
      <Field name="Starts before (IST)"><input type="datetime-local" value={filters.to} onChange={(event) => change('to')(event.target.value)} /></Field>
    </div>
    <ListPage key={JSON.stringify(query)} url={`${base}/assessments`} filters={query} empty="No matching assessments.">
      {(items) => <Table caption="Institutional assessments" rows={items} columns={[
        ['Assessment', (row) => <Link className="problem-title-link" to={`${base}/assessments/${row.id}/${role === 'coordinator' ? 'edit' : 'results'}`}>{row.title}</Link>],
        ['Status', (row) => <StatusBadge value={row.status} />], ['Mode', (row) => label(row.gradingMode)],
        ['Start (IST)', (row) => istDate(row.startAt)], ['Results', (row) => <Link to={`${base}/assessments/${row.id}/results`}>Participants and results</Link>],
      ]} />}
    </ListPage>
  </section>;
}
export function CoordinatorAssessments() {
  const { institutionId } = useParams();
  return <div className="page-container phase6-page p7-page"><ScopeNav institutionId={institutionId} /><StaffAssessmentList /></div>;
}

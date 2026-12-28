import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { EmptyState, LoadingState, Modal, PaginationControls, Phase6Error, StatusBadge } from '../phase6/Phase6Ui.jsx';
import { usePhase7Mutation, usePhase7Resource } from '../../hooks/usePhase7.js';
import { label } from '../../utils/phase6.js';
import { metric, scopePath, withQuery } from '../../utils/phase7.js';
import './phase7.css';

export function DataState({ resource, children }) {
  if (resource.error) return <Phase6Error error={resource.error} retry={resource.retry} localized />;
  if (!resource.data) return <LoadingState />;
  return <>{resource.loading && <p className="p7-refresh">Refreshing current data…</p>}{children(resource.data)}</>;
}

export function Field({ name, children }) {
  return <label className="problem-field"><span>{name}</span>{children}</label>;
}
export function SelectField({ name, value, onChange, options, empty }) {
  return <Field name={name}><select value={value} onChange={(event) => onChange(event.target.value)}>
    {empty != null && <option value="">{empty}</option>}
    {options.map((option) => typeof option === 'string' ? <option key={option} value={option}>{label(option)}</option>
      : <option key={option.value} value={option.value}>{option.label}</option>)}
  </select></Field>;
}
export function SearchField({ value, onChange, name = 'Search' }) {
  return <Field name={name}><input type="search" value={value} onChange={(event) => onChange(event.target.value)} /></Field>;
}
export function ListPage({ url, filters, children, empty = 'No records found.', interval, renderEmpty = false }) {
  const [page, setPage] = useState(1);
  const resource = usePhase7Resource(withQuery(url, { ...filters, page, limit: 20 }), { interval });
  return <DataState resource={resource}>{(data) => <>
    {data.items.length || renderEmpty ? children(data.items, resource, data) : <EmptyState>{empty}</EmptyState>}
    <PaginationControls pagination={data.pagination} onPage={setPage} />
  </>}</DataState>;
}
export function ConfirmAction({ action, onClose, onDone, onReload }) {
  const mutation = usePhase7Mutation();
  const [reason, setReason] = useState('');
  return <Modal title={action.title} busy={mutation.pending} onClose={onClose}>
    <p>{action.description}</p>
    <form className="p7-form" onSubmit={(event) => {
      event.preventDefault();
      void mutation.submit(action.method ?? 'post', action.url, { ...action.body, ...(action.reason && { reason: reason.trim() }) }, onDone);
    }}>
      {action.reason && <Field name="Reason"><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>}
      <Phase6Error error={mutation.error} localized reload={onReload} />
      <button className="button-primary" disabled={mutation.pending || mutation.waiting || (action.reason && !reason.trim())}>{mutation.pending ? 'Working…' : action.title}</button>
    </form>
  </Modal>;
}
export function ScopeNav({ role = 'coordinator', institutionId }) {
  const base = scopePath(role, institutionId);
  return <nav className="p7-tabs" aria-label="Institution navigation">
    <NavLink end to={role === 'admin' ? base : `/coordinator/dashboard?institutionId=${institutionId}`}>Overview</NavLink>
    {role === 'coordinator' && <><NavLink to={`${base}/batches`}>Batches</NavLink><NavLink to={`${base}/students`}>Students</NavLink><NavLink to={`${base}/assessments`}>Assessments</NavLink></>}
    {role === 'admin' && <Link to="/admin/institutions">All institutions</Link>}
  </nav>;
}
export function Table({ caption, columns, rows, rowKey = (row, index) => row.id ?? index }) {
  return rows.length ? <div className="p7-table-scroll" tabIndex={0} role="region" aria-label={caption}>
    <table className="p7-table"><caption>{caption}</caption><thead><tr>{columns.map(([heading]) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={rowKey(row, index)}>{columns.map(([heading, render]) => <td key={heading}>{render(row)}</td>)}</tr>)}</tbody>
    </table></div> : <EmptyState>No {caption.toLowerCase()} available.</EmptyState>;
}
export function Leaderboard({ data }) {
  return <section className="problem-panel p7-section">
    <div className="p6-actions"><h2>Leaderboard</h2><StatusBadge value={data.resultStatus} /></div>
    {data.selfPosition && <p>Your position: {data.selfPosition.rank}</p>}
    <Table caption="Ranked participants" rows={data.items} columns={[
      ['Rank', (row) => row.rank], ['Participant', (row) => <>{row.displayName}{row.isSelf && ' (you)'}</>],
      ['Score', (row) => `${row.totalScore} / ${row.maximumScore}`], ['Mode', (row) => label(row.gradingMode)],
    ]} />
    {data.excludedCounts && <p>Excluded from ranking: {Object.entries(data.excludedCounts).map(([key, value]) => `${label(key)} ${value}`).join(' · ')}</p>}
  </section>;
}
export function ResultSummary({ result }) {
  return <section className="problem-panel p7-section">
    <div className="p6-actions"><StatusBadge value={result.attemptStatus} /><StatusBadge value={result.evidenceStatus} /><StatusBadge value={result.gradingMode} /><StatusBadge value={result.resultStatus} /></div>
    <dl className="p7-metrics">
      <div><dt>Score</dt><dd>{metric(result.totalScore)} / {result.maximumScore}</dd></div>
      <div><dt>Known points</dt><dd>{metric(result.knownPoints)}</dd></div>
      <div><dt>Percentage</dt><dd>{metric(result.percentage, false, '%')}</dd></div>
      <div><dt>Rank</dt><dd>{result.rank ?? 'Unavailable or unranked'}</dd></div>
      <div><dt>Solved problems</dt><dd>{metric(result.solvedCount)}</dd></div>
      <div><dt>Attempted problems</dt><dd>{metric(result.attemptedCount)}</dd></div>
    </dl>
    <Table caption="Problem results" rows={result.problems ?? []} columns={[
      ['Problem', (row) => row.title], ['Points', (row) => `${metric(row.earnedPoints)} / ${row.points}`],
      ['Evidence', (row) => <StatusBadge value={row.evidenceStatus} />],
      ['Verdict', (row) => row.permittedVerdict ? label(row.permittedVerdict.replaceAll('_', '-')) : 'Unavailable'],
    ]} />
  </section>;
}

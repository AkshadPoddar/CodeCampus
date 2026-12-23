import { useState } from 'react';
import { useProblemResource } from '../hooks/useProblemRequest.js';
import { usePhase6Mutation } from '../hooks/usePhase6Mutation.js';
import { phase6Actions, phase6Urls } from '../services/phase6Service.js';
import { dateTime, enrollmentStatuses, label } from '../utils/phase6.js';
import { EmptyState, Modal, PageHeading, PaginationControls, Phase6Error, ResourceState, StatusBadge } from '../components/phase6/Phase6Ui.jsx';
import { Curriculum, EnrollmentCard, TrackCards, TrackFilters, TrackProgress } from '../components/phase6/TrackUi.jsx';

export function EnrollmentActions({ enrollment, pending, onChange, onTarget, target, setTarget }) {
  const active = enrollment.status === 'active';
  return <div className="p6-section">
    <div className="p6-actions">
      {active ? <button type="button" className="problem-button" disabled={pending} onClick={() => onChange({ status: 'paused' })}>Pause</button>
        : <button type="button" className="problem-button" disabled={pending} onClick={() => onChange({ status: 'active' })}>Resume</button>}
      <button type="button" className="problem-button" disabled={pending || !active} onClick={() => onChange({ primary: !enrollment.isPrimary })}>{enrollment.isPrimary ? 'Clear primary' : 'Set as primary'}</button>
      {enrollment.status !== 'left' && <button type="button" className="problem-button problem-danger" disabled={pending} onClick={() => {
        if (window.confirm(`Leave ${enrollment.curriculum.title}? Your enrollment and earned progress will be retained.`)) onChange({ status: 'left' });
      }}>Leave track</button>}
    </div>
    <form className="p6-actions" onSubmit={(event) => { event.preventDefault(); onTarget(target); }}>
      <label className="problem-field">Target completion date<input type="date" value={target} disabled={pending} onChange={(event) => setTarget(event.target.value)} /></label>
      <button type="submit" className="problem-button" disabled={pending || target === (enrollment.targetCompletionDate ?? '')}>Save target date</button>
    </form>
    {pending && <p role="status" className="p6-muted">Updating enrollment…</p>}
  </div>;
}

function EnrollmentDetail({ enrollment, onUpdated, close }) {
  const mutation = usePhase6Mutation();
  const [target, setTarget] = useState(enrollment.targetCompletionDate ?? '');
  const [notice, setNotice] = useState('');
  function change(fields) {
    void mutation.submit((signal) => phase6Actions.updateEnrollment(enrollment.trackId, { expectedVersion: enrollment.version, ...fields }, signal), () => {
      setNotice('Enrollment updated.'); onUpdated();
    });
  }
  return <Modal title={enrollment.curriculum.title} busy={mutation.pending} onClose={close}>
    <div className="p6-actions"><StatusBadge value={enrollment.status} />{enrollment.isPrimary && <span className="problem-badge p6-status--active">Primary track</span>}</div>
    <p className="p6-muted">Your enrolled curriculum · Version {enrollment.enrolledTrackVersion} · Joined {dateTime(enrollment.enrolledAt)}</p>
    <TrackProgress progress={enrollment.progress} />
    {enrollment.progress.completedAt ? <p className="auth-message">Requirements completed {dateTime(enrollment.progress.completedAt)}.</p>
      : <p className="p6-muted">Requirements remain incomplete. Unavailable required problems stay in your curriculum.</p>}
    {notice && <p role="status" className="auth-message">{notice}</p>}
    <Phase6Error error={mutation.error} reload={onUpdated} />
    <EnrollmentActions enrollment={enrollment} pending={mutation.pending} onChange={change} target={target} setTarget={setTarget}
      onTarget={(value) => change({ targetCompletionDate: value || null })} />
    <Curriculum track={enrollment.curriculum} progress={enrollment.progress} />
  </Modal>;
}

function EnrollmentDialog({ trackId, close, onUpdated }) {
  const resource = useProblemResource(phase6Urls.enrollmentProgress(trackId));
  if (!resource.data) return <Modal title="Enrollment progress" onClose={close}><ResourceState resource={resource} loading="Loading enrollment and progress…" /></Modal>;
  return <EnrollmentDetail key={resource.data.version} enrollment={resource.data} close={close} onUpdated={() => { resource.retry(); onUpdated(); }} />;
}

function CatalogDetail({ track, close, onEnrolled, reload }) {
  const [target, setTarget] = useState('');
  const mutation = usePhase6Mutation();
  return <Modal title={track.title} busy={mutation.pending} onClose={close}>
    <p className="p6-muted">{track.moduleCount} modules · {track.requiredProblemCount} required · {track.optionalProblemCount} optional</p>
    <Curriculum track={track} />
    <form className="p6-section p6-divider" onSubmit={(event) => {
      event.preventDefault(); void mutation.submit((signal) => phase6Actions.enroll(track.id, { targetCompletionDate: target || null }, signal), onEnrolled);
    }}>
      <h3>Join this track</h3><label className="problem-field">Target completion date (optional)<input type="date" value={target} disabled={mutation.pending} onChange={(event) => setTarget(event.target.value)} /></label>
      <p className="p6-muted">An existing enrollment keeps its original curriculum and target date. Edit your target from enrollment management.</p>
      <Phase6Error error={mutation.error} reload={reload} /><button type="submit" className="button-primary" disabled={mutation.pending}>{mutation.pending ? 'Enrolling…' : 'Enroll in track'}</button>
    </form>
  </Modal>;
}
function CatalogDialog({ slug, close, onEnrolled }) {
  const resource = useProblemResource(phase6Urls.track(slug));
  return resource.data ? <CatalogDetail track={resource.data} close={close} onEnrolled={onEnrolled} reload={resource.retry} />
    : <Modal title="Placement track" onClose={close}><ResourceState resource={resource} loading="Loading track details…" /></Modal>;
}

export function StudentTracksPage() {
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [enrollmentPage, setEnrollmentPage] = useState(1);
  const [status, setStatus] = useState('');
  const [selection, setSelection] = useState(null);
  const [notice, setNotice] = useState('');
  const catalog = useProblemResource(phase6Urls.catalog({ ...filters, page, recommendations: true }));
  const enrollments = useProblemResource(phase6Urls.enrollments({ page: enrollmentPage, status }));
  const open = (track) => setSelection({ type: 'catalog', slug: track.slug });
  const manage = (enrollment) => setSelection({ type: 'enrollment', trackId: enrollment.trackId });
  return <div className="page-container problem-page phase6-page">
    <PageHeading title="Placement tracks" description="Choose a structured curriculum and track your progress as you practice." />
    {notice && <p className="auth-message" role="status">{notice}</p>}
    <section className="p6-section"><div className="p6-section-heading"><h2>My enrolled tracks</h2>
      <label className="problem-field">Enrollment status<select value={status} onChange={(event) => { setStatus(event.target.value); setEnrollmentPage(1); }}>
        <option value="">All enrollments</option>{enrollmentStatuses.map((value) => <option key={value} value={value}>{label(value)}</option>)}
      </select></label></div>
      {enrollments.data ? <>{enrollments.data.items.length ? <div className="p6-grid">{enrollments.data.items.map((enrollment) => <EnrollmentCard key={enrollment.id} enrollment={enrollment} onOpen={manage} />)}</div>
        : <EmptyState>{status ? 'No enrollments match this status.' : 'You haven’t enrolled in a track yet. Explore the catalog below.'}</EmptyState>}
        <PaginationControls name="Enrollments" pagination={enrollments.data.pagination} onPage={setEnrollmentPage} /></>
        : <ResourceState resource={enrollments} loading="Loading your enrolled tracks…" />}
    </section>
    {catalog.data && <section className="p6-section"><h2>Recommended for you</h2><TrackCards items={catalog.data.recommended ?? []} onOpen={open} empty="No track recommendations yet. Explore the published catalog." /></section>}
    <section className="p6-section"><h2>Discover tracks</h2><TrackFilters onFilter={(value) => { setFilters(value); setPage(1); }} />
      {catalog.data ? <><TrackCards items={catalog.data.items} onOpen={open} /><PaginationControls name="Placement tracks" pagination={catalog.data.pagination} onPage={setPage} /></>
        : <ResourceState resource={catalog} loading="Loading published placement tracks…" />}
    </section>
    {selection?.type === 'catalog' && <CatalogDialog key={selection.slug} slug={selection.slug} close={() => setSelection(null)} onEnrolled={(enrollment) => {
      setNotice('Enrollment ready. Your saved curriculum and progress are available.'); enrollments.retry(); manage(enrollment);
    }} />}
    {selection?.type === 'enrollment' && <EnrollmentDialog key={selection.trackId} trackId={selection.trackId} close={() => setSelection(null)} onUpdated={() => { setNotice('Enrollment updated.'); enrollments.retry(); }} />}
  </div>;
}

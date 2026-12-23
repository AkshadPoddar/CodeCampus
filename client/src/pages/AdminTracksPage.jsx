import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useProblemResource } from '../hooks/useProblemRequest.js';
import { usePhase6Mutation } from '../hooks/usePhase6Mutation.js';
import { phase6Actions, phase6Urls } from '../services/phase6Service.js';
import { dateTime, label } from '../utils/phase6.js';
import { trackActions, trackFormValues } from '../utils/trackEditor.js';
import { EmptyState, Modal, PageHeading, PaginationControls, Phase6Error, ResourceState, StatusBadge } from '../components/phase6/Phase6Ui.jsx';
import { Curriculum, TrackFilters } from '../components/phase6/TrackUi.jsx';
import { TrackEditor } from '../components/phase6/TrackEditor.jsx';
import { useUnsavedTrackWarning } from '../hooks/useUnsavedTrackWarning.js';
import { ProblemBadge } from '../components/problems/ProblemUi.jsx';

export function AdminTrackList({ tracks, onOpen }) {
  if (!tracks.length) return <EmptyState>No placement tracks match these filters. Create a draft to start authoring a curriculum.</EmptyState>;
  return <div className="p6-scroll problem-table-wrap" tabIndex={0} aria-label="Placement track table">
    <table className="problem-table"><caption className="sr-only">Administrator placement tracks</caption><thead><tr>
      {['Title and slug', 'Category', 'Difficulty', 'Status', 'Curriculum version', 'Updated', 'Actions'].map((heading) => <th key={heading} scope="col">{heading}</th>)}
    </tr></thead><tbody>{tracks.map((track) => <tr key={track.id}>
      <th scope="row" data-label="Title and slug"><strong>{track.title}</strong><p className="p6-muted">{track.slug}</p></th>
      <td data-label="Category">{label(track.category)}</td><td data-label="Difficulty"><ProblemBadge value={track.difficulty} /></td><td data-label="Status"><ProblemBadge value={track.status} /></td>
      <td data-label="Curriculum version">{track.version}</td><td data-label="Updated">{dateTime(track.updatedAt)}</td>
      <td data-label="Actions"><button type="button" className="problem-button" aria-label={`Manage ${track.title}`} onClick={() => onOpen(track)}>{track.status === 'draft' ? 'Manage draft' : 'View track'}</button></td>
    </tr>)}</tbody></table>
  </div>;
}
export function PublicationPreview({ track, pending, onEdit, onTransition, error, reload }) {
  return <div className="p6-section">
    <div className="p6-actions"><StatusBadge value={track.status} /><span className="p6-muted">Curriculum v{track.version} · Edit v{track.editVersion} · /{track.slug}</span></div>
    <p className="p6-muted">{track.requiredProblemCount} required · {track.optionalProblemCount} optional · {track.moduleCount} modules</p>
    {track.status === 'draft' && <section className="problem-panel p6-panel"><h3>Publication checklist</h3>
      {track.publicationIssues.length ? <ul className="p6-inline-list p6-field-error">{track.publicationIssues.map(({ field, message }, index) => <li key={index}>{field}: {message}</li>)}</ul> : <p className="auth-message">Ready to publish.</p>}
    </section>}
    <Phase6Error error={error} reload={reload} />
    <div className="p6-actions">{track.status === 'draft' && <button type="button" className="button-primary" disabled={pending} onClick={onEdit}>Edit draft</button>}
      {trackActions(track.status).map((action) => <button key={action} type="button" className={`problem-button${action === 'archive' ? ' problem-danger' : ''}`} disabled={pending || (action === 'publish' && track.publicationIssues.length > 0)} onClick={() => onTransition(action)}>{label(action)}</button>)}</div>
    {pending && <p className="p6-muted" role="status">Updating track…</p>}
    <Curriculum track={track} />
  </div>;
}

function TrackManager({ initial, close, onUpdated, reload }) {
  const [track, setTrack] = useState(initial);
  const [editing, setEditing] = useState(!initial);
  const [values, setValues] = useState(() => trackFormValues(initial));
  const [notice, setNotice] = useState('');
  const mutation = usePhase6Mutation();
  const dirty = editing && JSON.stringify(values) !== JSON.stringify(trackFormValues(track));
  useUnsavedTrackWarning(dirty);

  function resetEdit() { setValues(trackFormValues(track)); setEditing(false); mutation.clearError(); }
  function allowDiscard() { return !dirty || window.confirm('Discard your unsaved track changes?'); }
  function leave() { if (allowDiscard()) close(); }
  function cancelEdit() { if (allowDiscard()) { if (track) resetEdit(); else close(); } }
  function save(payload) {
    const operation = track ? (signal) => phase6Actions.updateTrack(track.id, payload, signal) : (signal) => phase6Actions.createTrack(payload, signal);
    void mutation.submit(operation, (updated) => { setTrack(updated); setValues(trackFormValues(updated)); setEditing(false); setNotice('Draft saved.'); onUpdated(); });
  }
  function transition(action) {
    if (!window.confirm(`${label(action)} “${track.title}”?`)) return;
    void mutation.submit((signal) => phase6Actions.transitionTrack(track.id, action, track.editVersion, signal), (updated) => {
      setTrack(updated); setValues(trackFormValues(updated)); setNotice(`Track status: ${label(updated.status)}.`); onUpdated();
    });
  }
  function reloadTrack() { if (track && allowDiscard()) reload(track.id); }
  return <Modal title={editing ? track ? `Edit ${track.title}` : 'Create placement track' : track.title} wide busy={mutation.pending} onClose={leave}>
    {notice && <p className="auth-message" role="status">{notice}</p>}
    {editing ? <TrackEditor track={track} values={values} onChange={setValues} onSave={save} onCancel={cancelEdit} onReload={reloadTrack} dirty={dirty} mutation={mutation} />
      : <PublicationPreview track={track} pending={mutation.pending} error={mutation.error} reload={reloadTrack}
        onEdit={() => { setValues(trackFormValues(track)); setEditing(true); setNotice(''); mutation.clearError(); }} onTransition={transition} />}
  </Modal>;
}
function AdminTrackDialog({ trackId, close, onUpdated, reload }) {
  const resource = useProblemResource(phase6Urls.adminTrack(trackId));
  return resource.data ? <TrackManager key={`${resource.data.id}:${resource.data.editVersion}`} initial={resource.data} close={close} onUpdated={onUpdated} reload={reload} />
    : <Modal title="Placement track" wide onClose={close}><ResourceState resource={resource} loading="Loading track preview…" /></Modal>;
}

export function AdminTracksPage() {
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState(null);
  const [revision, setRevision] = useState(0);
  const resource = useProblemResource(phase6Urls.adminTracks({ ...filters, page }));
  const close = () => setSelection(null);
  const reload = (trackId) => { setSelection({ id: trackId }); setRevision((value) => value + 1); resource.retry(); };
  return <div className="page-container problem-page phase6-page">
    <PageHeading title="Manage placement tracks" description="Create and maintain independent CodeCampus practice curricula."><button type="button" className="button-primary" onClick={() => setSelection({ create: true })}><Plus size={17} aria-hidden="true" /> Create track</button></PageHeading>
    <TrackFilters administrator onFilter={(value) => { setFilters(value); setPage(1); }} />
    {resource.data ? <><AdminTrackList tracks={resource.data.items} onOpen={(track) => setSelection({ id: track.id })} /><PaginationControls pagination={resource.data.pagination} name="Admin tracks" onPage={setPage} /></>
      : <ResourceState resource={resource} loading="Loading placement tracks…" />}
    {selection?.create && <TrackManager key={`create:${revision}`} close={close} onUpdated={resource.retry} reload={reload} />}
    {selection?.id && <AdminTrackDialog key={`${selection.id}:${revision}`} trackId={selection.id} close={close} onUpdated={resource.retry} reload={reload} />}
  </div>;
}

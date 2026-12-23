import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useProblemResource } from '../../hooks/useProblemRequest.js';
import { adminProblemsUrl, topicsUrl } from '../../services/problemService.js';
import { phase6ListUrl } from '../../services/phase6Service.js';
import { categories, label, phase6Error } from '../../utils/phase6.js';
import { difficulties } from '../../utils/problems.js';
import { addProblemReference, moveItem, trackLimits, trackProblemIds, validateTrack } from '../../utils/trackEditor.js';
import { ProblemBadge } from '../problems/ProblemUi.jsx';
import { EmptyState, PaginationControls, Phase6Error, ProblemReference, ResourceState } from './Phase6Ui.jsx';

function ErrorText({ field, errors }) {
  return errors[field] ? <small role="alert" className="p6-field-error">{errors[field]}</small> : null;
}
function reorderButtons(index, length, onMove, title) {
  return <><button type="button" className="problem-button" disabled={index === 0} aria-label={`Move ${title} up`} onClick={() => onMove(-1)}><ArrowUp size={15} aria-hidden="true" /> Up</button>
    <button type="button" className="problem-button" disabled={index === length - 1} aria-label={`Move ${title} down`} onClick={() => onMove(1)}><ArrowDown size={15} aria-hidden="true" /> Down</button></>;
}
export function ProblemPicker({ selectedIds, onPick, onClose, full = false }) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState({ search: '', status: 'published', page: 1 });
  const resource = useProblemResource(phase6ListUrl(adminProblemsUrl, { ...query, limit: 10 }));
  return <section className="problem-panel p6-panel"><div className="p6-section-heading"><h3>Select problems</h3><button type="button" className="problem-button" onClick={onClose}>Done selecting</button></div>
    <div className="p6-actions"><label className="problem-field">Search problem titles<input type="search" maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => {
      if (event.key === 'Enter') { event.preventDefault(); setQuery((current) => ({ ...current, search: search.trim(), page: 1 })); }
    }} /></label><button type="button" className="problem-button" onClick={() => setQuery((current) => ({ ...current, search: search.trim(), page: 1 }))}>Search problems</button>
      <label className="problem-field">Problem status<select value={query.status} onChange={(event) => setQuery((current) => ({ ...current, status: event.target.value, page: 1 }))}><option value="published">Published</option><option value="">All statuses</option><option value="draft">Draft</option><option value="archived">Archived</option></select></label></div>
    {resource.data ? <>{resource.data.items.length ? <ul className="p6-list">{resource.data.items.map((problem) => {
      const exists = selectedIds.includes(problem.id);
      return <li className="p6-row p6-divider" key={problem.id}><div><strong>#{problem.problemNumber} {problem.title}</strong><div className="p6-actions"><ProblemBadge value={problem.difficulty} /><ProblemBadge value={problem.status} /></div></div>
        <button className="problem-button" type="button" disabled={exists || full} onClick={() => onPick(problem)} aria-label={`Add ${problem.title}`}>{exists ? 'Already added' : 'Add problem'}</button></li>;
    })}</ul> : <EmptyState>No matching problems.</EmptyState>}
    <PaginationControls pagination={resource.data.pagination} name="Problem search" onPage={(page) => setQuery((current) => ({ ...current, page }))} /></>
      : <ResourceState resource={resource} loading="Loading problem catalog…" />}
  </section>;
}

export function ModuleEditor({ modules, onChange, errors, disabled }) {
  const [picker, setPicker] = useState(null);
  const ids = trackProblemIds(modules);
  function edit(index, fields) { onChange(modules.map((module, position) => position === index ? { ...module, ...fields } : module)); }
  function editProblems(index, problems) { edit(index, { problems }); }
  return <fieldset className="p6-section" disabled={disabled}><legend>Ordered curriculum ({modules.length}/{trackLimits.modules} modules · {ids.length}/{trackLimits.totalProblems} problems)</legend>
    <ErrorText field="modules" errors={errors} />
    {!modules.length && <EmptyState>Add a module to begin the curriculum.</EmptyState>}
    {modules.map((module, index) => <article className="problem-panel p6-panel" key={module.clientId}>
      <div className="p6-section-heading"><h3>Module {index + 1}</h3><div className="p6-actions">
        {reorderButtons(index, modules.length, (direction) => onChange(moveItem(modules, index, direction)), `module ${index + 1}`)}
        <button type="button" className="problem-button problem-danger" onClick={() => { if (picker === module.clientId) setPicker(null); onChange(modules.filter((other) => other.clientId !== module.clientId)); }}>Remove module</button>
      </div></div>
      <label className="problem-field">Module {index + 1} title<input maxLength={120} value={module.title} onChange={(event) => edit(index, { title: event.target.value })} /><ErrorText field={`modules.${index}.title`} errors={errors} /></label>
      <label className="problem-field">Module description<textarea rows={2} maxLength={500} value={module.description} onChange={(event) => edit(index, { description: event.target.value })} /><ErrorText field={`modules.${index}.description`} errors={errors} /></label>
      <p className="p6-muted">{module.problems.length}/{trackLimits.perModule} problems</p><ErrorText field={`modules.${index}.problems`} errors={errors} />
      <ol className="p6-list">{module.problems.map((entry, problemIndex) => <li className="p6-section p6-divider" key={entry.problemId}>
        <ProblemReference problem={entry.problem} problemId={entry.problemId} availability={entry.availability} link={false} />
        <ErrorText field={`modules.${index}.problems.${problemIndex}.problemId`} errors={errors} />
        <div className="p6-actions"><label className="p6-check"><input type="checkbox" checked={entry.required} onChange={(event) => editProblems(index, module.problems.map((problem) => problem.problemId === entry.problemId ? { ...problem, required: event.target.checked } : problem))} />Required</label>
          {reorderButtons(problemIndex, module.problems.length, (direction) => editProblems(index, moveItem(module.problems, problemIndex, direction)), entry.problem?.title ?? `problem ${problemIndex + 1}`)}
          <button type="button" className="problem-button problem-danger" aria-label={`Remove ${entry.problem?.title ?? 'problem'}`} onClick={() => editProblems(index, module.problems.filter((problem) => problem.problemId !== entry.problemId))}><X size={15} aria-hidden="true" /> Remove</button></div>
      </li>)}</ol>
      {picker === module.clientId ? <ProblemPicker selectedIds={ids} full={module.problems.length >= trackLimits.perModule || ids.length >= trackLimits.totalProblems}
        onPick={(problem) => onChange(addProblemReference(modules, module.clientId, problem))} onClose={() => setPicker(null)} />
        : <button type="button" className="problem-button" disabled={module.problems.length >= trackLimits.perModule || ids.length >= trackLimits.totalProblems} onClick={() => setPicker(module.clientId)}><Plus size={15} aria-hidden="true" /> Add problem</button>}
    </article>)}
    <button type="button" className="problem-button" disabled={modules.length >= trackLimits.modules} onClick={() => onChange([...modules, { clientId: crypto.randomUUID(), title: '', description: '', problems: [] }])}><Plus size={15} aria-hidden="true" /> Add module</button>
  </fieldset>;
}

export function AdminTrackForm({ track, values, onChange, onSave, onCancel, onReload, dirty, mutation, topics }) {
  const [submitted, setSubmitted] = useState(false);
  const checked = validateTrack(values, track);
  const normalized = mutation.error ? phase6Error(mutation.error) : null;
  const serverIssues = Object.fromEntries((normalized?.fields ?? []).map(({ field, message }) => [field, message]));
  if (!track && normalized?.status === 409 && normalized.message.toLowerCase().includes('slug')) serverIssues.slug = normalized.message;
  const errors = { ...serverIssues, ...(submitted ? checked.errors : {}) };
  const set = (field, value) => onChange({ ...values, [field]: value });
  return <form className="p6-section" onSubmit={(event) => {
    event.preventDefault(); setSubmitted(true); if (!Object.keys(checked.errors).length && !mutation.pending) onSave(checked.payload);
  }} noValidate>
    {dirty && <p className="p6-muted" role="status">Unsaved changes</p>}
    <Phase6Error error={mutation.error} reload={track ? onReload : undefined} />
    <fieldset className="p6-two-columns" disabled={mutation.pending}>
      <label className="problem-field p6-full">Title<input required minLength={2} maxLength={120} value={values.title} onChange={(event) => set('title', event.target.value)} aria-invalid={Boolean(errors.title)} /><ErrorText field="title" errors={errors} /></label>
      <label className="problem-field p6-full">Slug<input required maxLength={100} value={values.slug} readOnly={Boolean(track)} onChange={(event) => set('slug', event.target.value)} aria-invalid={Boolean(errors.slug)} /><ErrorText field="slug" errors={errors} /></label>
      <label className="problem-field p6-full">Description<textarea rows={3} maxLength={2000} value={values.description} onChange={(event) => set('description', event.target.value)} /><ErrorText field="description" errors={errors} /></label>
      <label className="problem-field">Category<select value={values.category} onChange={(event) => set('category', event.target.value)}>{categories.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select><ErrorText field="category" errors={errors} /></label>
      {values.category === 'company-style' && <label className="problem-field">Independent company-style label<input value={values.companyLabel} maxLength={80} onChange={(event) => set('companyLabel', event.target.value)} /><ErrorText field="companyLabel" errors={errors} /></label>}
      <label className="problem-field">Difficulty<select value={values.difficulty} onChange={(event) => set('difficulty', event.target.value)}>{difficulties.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select><ErrorText field="difficulty" errors={errors} /></label>
      <label className="problem-field">Estimated duration (days)<input type="number" min={1} max={365} value={values.estimatedDurationDays} onChange={(event) => set('estimatedDurationDays', event.target.value)} /><ErrorText field="estimatedDurationDays" errors={errors} /></label>
      <label className="problem-field p6-full">Objectives (one per line, up to 10)<textarea rows={4} value={values.objectives} onChange={(event) => set('objectives', event.target.value)} /><ErrorText field="objectives" errors={errors} /></label>
      <fieldset className="problem-topic-options p6-full"><legend>Prerequisites ({values.prerequisites.length}/24)</legend>
        {topics.data ? topics.data.topics.map(({ id, label: title }) => <label key={id}><input type="checkbox" checked={values.prerequisites.includes(id)} disabled={!values.prerequisites.includes(id) && values.prerequisites.length >= 24}
          onChange={(event) => set('prerequisites', event.target.checked ? [...values.prerequisites, id] : values.prerequisites.filter((topic) => topic !== id))} />{title}</label>) : <ResourceState resource={topics} loading="Loading prerequisites…" />}
        <ErrorText field="prerequisites" errors={errors} />
      </fieldset>
    </fieldset>
    <ModuleEditor modules={values.modules} onChange={(modules) => set('modules', modules)} errors={errors} disabled={mutation.pending} />
    <div className="p6-actions"><button type="submit" className="button-primary" disabled={mutation.pending || Boolean(track && !dirty)}>{mutation.pending ? 'Saving draft…' : 'Save draft'}</button>
      <button type="button" className="problem-button" disabled={mutation.pending} onClick={onCancel}>Cancel</button></div>
  </form>;
}

export function TrackEditor(props) {
  const topics = useProblemResource(topicsUrl);
  return <AdminTrackForm {...props} topics={topics} />;
}

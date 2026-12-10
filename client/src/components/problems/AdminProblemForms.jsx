import { useEffect, useState } from 'react';
import { Check, Circle } from 'lucide-react';
import { difficulties, displayLabel } from '../../utils/problems.js';
import { problemFormValues, testCaseFormValues, validateProblemForm, validateTestCaseForm } from '../../utils/problemForms.js';
import { ProblemError } from './ProblemUi.jsx';

function ValidationErrors({ errors }) {
  return errors.length > 0 && <ul className="auth-message auth-error problem-form-errors" role="alert">
    {errors.map((message) => <li key={message}>{message}</li>)}
  </ul>;
}

export function PublicationChecklist({ publication }) {
  return <section className="problem-panel publication-checklist" aria-labelledby="checklist-title">
    <h2 id="checklist-title">Publication checklist</h2>
    <p>{publication.ready ? 'Ready to publish.' : 'Complete these requirements before publishing.'}</p>
    <ul>{publication.checks.map(({ field, message, complete }) =>
      <li key={field}>{complete ? <Check size={17} aria-hidden="true" /> : <Circle size={17} aria-hidden="true" />}
        <span><span className="sr-only">{complete ? 'Complete: ' : 'Incomplete: '}</span>{message}</span></li>)}</ul>
  </section>;
}

export function AdminProblemForm({ problem, topics, mutation, onSave, onCancel }) {
  const [values, setValues] = useState(() => problemFormValues(problem));
  const [saved, setSaved] = useState(() => problemFormValues(problem));
  const [errors, setErrors] = useState([]);
  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function edit(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function submit(event) {
    event.preventDefault();
    const result = validateProblemForm(values);
    setErrors(result.errors);
    if (!result.errors.length) onSave(result.payload, () => setSaved(values));
  }

  return <form className="problem-form problem-panel" onSubmit={submit} noValidate>
    <ValidationErrors errors={errors} />
    <ProblemError error={mutation.error} />
    <fieldset className="problem-form-fields" disabled={mutation.pending}>
      <label className="problem-field">Title (required)
        <input value={values.title} minLength={2} maxLength={120} required onChange={(event) => edit('title', event.target.value)} />
      </label>
      <label className="problem-field">Difficulty
        <select value={values.difficulty} onChange={(event) => edit('difficulty', event.target.value)}>
          {difficulties.map((value) => <option key={value} value={value}>{displayLabel(value)}</option>)}
        </select>
      </label>
      <fieldset className="problem-topic-options">
        <legend>Topics (up to 10)</legend>
        {topics.map(({ id, label }) => <label key={id}>
          <input type="checkbox" checked={values.topics.includes(id)} onChange={(event) =>
            edit('topics', event.target.checked ? [...values.topics, id] : values.topics.filter((topic) => topic !== id))} /> {label}
        </label>)}
      </fieldset>
      {[
        ['description', 'Description', 6000],
        ['inputFormat', 'Input format', 1500],
        ['outputFormat', 'Output format', 1500],
        ['constraints', 'Constraints (one per line)', undefined],
        ['hints', 'Hints (one per line)', undefined],
        ['java', 'Java starter code', 5000],
      ].map(([key, label, max]) => <label className="problem-field" key={key}>{label}
        <textarea className={key === 'java' ? 'problem-monospace' : ''} maxLength={max} rows={key === 'java' ? 8 : 3}
          spellCheck={key !== 'java'} value={values[key]} onChange={(event) => edit(key, event.target.value)} />
      </label>)}
      <div className="problem-code-grid">
        <label className="problem-field">Time limit (ms)
          <input type="number" min={100} max={10000} value={values.timeLimitMs}
            onChange={(event) => edit('timeLimitMs', event.target.value)} />
        </label>
        <label className="problem-field">Memory limit (MB)
          <input type="number" min={16} max={1024} value={values.memoryLimitMb}
            onChange={(event) => edit('memoryLimitMb', event.target.value)} />
        </label>
      </div>
    </fieldset>
    <div className="problem-row-actions">
      <button className="button-primary" disabled={mutation.pending}>{mutation.pending ? 'Saving…' : 'Save draft'}</button>
      <button type="button" className="problem-button" disabled={mutation.pending}
        onClick={() => { if (!dirty || window.confirm('Discard your unsaved changes?')) onCancel(); }}>Cancel</button>
    </div>
  </form>;
}

export function AdminTestCaseForm({ item, items, mutation, onSave, onCancel }) {
  const occupied = items.filter((candidate) => candidate.id !== item?.id).map(({ order }) => order);
  const lastOrder = Math.max(0, ...occupied);
  const nextOrder = lastOrder <= 9990 ? lastOrder + 10 : Array.from({ length: items.length + 1 }, (_, index) => index + 1)
    .find((order) => !occupied.includes(order));
  const [values, setValues] = useState(() => testCaseFormValues(item, nextOrder));
  const [errors, setErrors] = useState([]);

  function edit(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function submit(event) {
    event.preventDefault();
    const result = validateTestCaseForm(values, occupied);
    setErrors(result.errors);
    if (!result.errors.length) onSave(result.payload);
  }

  return <form className="problem-form problem-panel" onSubmit={submit} noValidate>
    <h2>{item ? 'Edit test case' : 'Add a test case'}</h2>
    <ValidationErrors errors={errors} />
    <fieldset className="problem-form-fields" disabled={mutation.pending}>
      <div className="problem-code-grid">
        <label className="problem-field">Visibility
          <select value={values.visibility} onChange={(event) => edit('visibility', event.target.value)}>
            <option value="sample">Sample</option><option value="hidden">Hidden</option>
          </select>
        </label>
        <label className="problem-field">Order
          <input type="number" value={values.order} min={1} max={10000} onChange={(event) => edit('order', event.target.value)} />
        </label>
      </div>
      {[['input', 'Input', 6000], ['expectedOutput', 'Expected output', 6000], ['explanation', 'Explanation (optional)', 1000]]
        .map(([key, label, max]) => <label className="problem-field" key={key}>{label}
          <textarea className={key === 'explanation' ? '' : 'problem-monospace'} spellCheck={key === 'explanation'}
            value={values[key]} maxLength={max} rows={4} onChange={(event) => edit(key, event.target.value)} />
        </label>)}
    </fieldset>
    <div className="problem-row-actions">
      <button className="button-primary" disabled={mutation.pending}>{mutation.pending ? 'Saving…' : 'Save test case'}</button>
      <button type="button" className="problem-button" disabled={mutation.pending} onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}

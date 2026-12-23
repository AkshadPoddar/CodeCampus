import { useState } from 'react';
import { useProblemResource } from '../../hooks/useProblemRequest.js';
import { phase6Urls } from '../../services/phase6Service.js';
import { topicsUrl } from '../../services/problemService.js';
import { difficulties } from '../../utils/problems.js';
import { dateTime, label, phase6Error } from '../../utils/phase6.js';
import { preferencePatch, preferenceValues } from '../../utils/practicePreferences.js';
import { PaginationControls, Phase6Error, ResourceState } from './Phase6Ui.jsx';

export function TimezoneNotice({ preferences }) {
  return <div className="p6-section p6-muted"><p>Effective timezone: <strong>{preferences.timezone}</strong></p>
    {preferences.pendingTimezone && <p>Pending timezone: <strong>{preferences.pendingTimezone}</strong>{preferences.effectiveAt && ` · Effective ${dateTime(preferences.effectiveAt, preferences.timezone)}`}</p>}
    <p>Timezone changes apply at a future calendar boundary. Today's issued plan keeps its original window.</p></div>;
}

function FieldError({ field, errors }) {
  return errors[field] ? <small className="p6-field-error" role="alert">{errors[field]}</small> : null;
}
function toggle(values, value, max) {
  if (values.includes(value)) return values.filter((item) => item !== value);
  return values.length < max ? [...values, value] : values;
}

export function PreferenceForm({ preferences, topics, catalog, onPage, pending, error, onSave, reload }) {
  const [values, setValues] = useState(() => preferenceValues(preferences));
  const [submitted, setSubmitted] = useState(false);
  const validated = preferencePatch(values, preferences);
  const serverIssues = error ? Object.fromEntries(phase6Error(error).fields.map(({ field, message }) => [field?.split('.')[0], message])) : {};
  const errors = { ...serverIssues, ...(submitted ? validated.errors : {}) };
  const set = (field, value) => setValues((previous) => ({ ...previous, [field]: value }));
  const availableTimezones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : ['Asia/Kolkata', 'UTC'];
  return <form className="p6-section" onSubmit={(event) => {
    event.preventDefault(); setSubmitted(true); if (validated.changed && !Object.keys(validated.errors).length && !pending) onSave(validated.body);
  }}>
    <TimezoneNotice preferences={preferences} />
    <div className="p6-two-columns">
      {[
        ['availableMinutes', 'Available minutes', 15, 240], ['newProblems', 'New-problem target', 0, 10], ['revisions', 'Revision target', 0, 15],
      ].map(([field, title, min, max]) => <label className="problem-field" key={field}>{title}<input type="number" min={min} max={max} step="1" required value={values[field]} disabled={pending} onChange={(event) => set(field, event.target.value)} aria-invalid={Boolean(errors[field])} /><FieldError field={field} errors={errors} /></label>)}
      <label className="problem-field">Preferred difficulty<select value={values.preferredDifficulty} disabled={pending} onChange={(event) => set('preferredDifficulty', event.target.value)}>
        <option value="">Any difficulty</option>{difficulties.map((value) => <option key={value} value={value}>{label(value)}</option>)}
      </select><FieldError field="preferredDifficulty" errors={errors} /></label>
      <label className="problem-field p6-full">Timezone<input required list="planning-timezones" value={values.timezone} maxLength={100} disabled={pending} onChange={(event) => set('timezone', event.target.value)} aria-invalid={Boolean(errors.timezone)} />
        <datalist id="planning-timezones">{[...new Set(['UTC', preferences.timezone, ...availableTimezones])].map((value) => <option key={value} value={value} />)}</datalist>
        <FieldError field="timezone" errors={errors} /></label>
    </div>
    <fieldset className="problem-topic-options" disabled={pending}><legend>Preferred topics ({values.preferredTopics.length}/8)</legend>
      {topics.data ? topics.data.topics.map(({ id, label: title }) => <label key={id}><input type="checkbox" checked={values.preferredTopics.includes(id)} disabled={!values.preferredTopics.includes(id) && values.preferredTopics.length >= 8}
        onChange={() => set('preferredTopics', toggle(values.preferredTopics, id, 8))} />{title}</label>) : <ResourceState resource={topics} loading="Loading topics…" />}
    </fieldset><FieldError field="preferredTopics" errors={errors} />
    <fieldset disabled={pending} className="p6-section"><legend>Placement interests ({values.placementInterests.length}/10)</legend>
      {values.placementInterests.length > 0 && <div className="p6-actions">{values.placementInterests.map((slug) => <button key={slug} type="button" className="problem-button" onClick={() => set('placementInterests', toggle(values.placementInterests, slug, 10))}>Remove {slug}</button>)}</div>}
      {catalog.data ? <><div className="p6-checkboxes">{catalog.data.items.map((track) => <label className="p6-check" key={track.id}><input type="checkbox" checked={values.placementInterests.includes(track.slug)}
        disabled={!values.placementInterests.includes(track.slug) && values.placementInterests.length >= 10} onChange={() => set('placementInterests', toggle(values.placementInterests, track.slug, 10))} />{track.title}</label>)}</div>
        {!catalog.data.items.length && <p className="p6-muted">No published tracks available.</p>}
        <PaginationControls pagination={catalog.data.pagination} name="Interest tracks" onPage={onPage} /></> : <ResourceState resource={catalog} loading="Loading placement interests…" />}
      <FieldError field="placementInterests" errors={errors} />
    </fieldset>
    <Phase6Error error={error} reload={reload} /><div className="p6-actions"><button type="submit" className="button-primary" disabled={pending || !validated.changed}>{pending ? 'Saving preferences…' : 'Save preferences'}</button></div>
  </form>;
}

export function PracticePreferences({ preferences, pending, error, onSave, reload }) {
  const [page, setPage] = useState(1);
  const topics = useProblemResource(topicsUrl);
  const catalog = useProblemResource(phase6Urls.catalog({ page }));
  return <PreferenceForm key={preferences.version} preferences={preferences} topics={topics} catalog={catalog} onPage={setPage} pending={pending} error={error} onSave={onSave} reload={reload} />;
}

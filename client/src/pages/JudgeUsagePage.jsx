import { ProblemRequestState } from '../components/problems/ProblemUi.jsx';
import { useProblemResource } from '../hooks/useProblemRequest.js';

export function JudgeUsagePage() {
  const usage = useProblemResource('/admin/judge/usage');
  const data = usage.data;
  return <div className="page-container problem-page">
    <header className="problem-page-heading"><div><h1>Judge Usage</h1>
      <p className="page-description">Daily execution credits and current queue activity.</p></div>
      <button type="button" className="problem-button" onClick={usage.retry}>Refresh usage</button></header>
    {!data ? <ProblemRequestState resource={usage} loading="Loading judge usage…" /> :
      <section className="problem-panel judge-summary">
        <h2>{data.enabled ? data.provider === 'mock' ? 'Mock judge · simulated credits' : 'JDoodle' : 'Judge disabled'}</h2>
        <dl className="judge-stats">{[
          ['Daily limit', 'dailyLimit'], ['Consumed', 'consumed'], ['Reserved', 'reserved'], ['Uncertain', 'uncertain'],
          ['Available to queue', 'remaining'], ['Queued jobs', 'queued'], ['Running jobs', 'running'],
          ...(data.provider === 'jdoodle' ? [
            ['JDoodle reported used', 'providerReported'], ['JDoodle reported remaining', 'providerRemaining'],
          ] : []),
        ].map(([label, field]) => <div key={field}><dt>{label}</dt><dd>{data[field] ?? 'Not available'}</dd></div>)}</dl>
        <p>Budget reset {data.resetAt ? new Date(data.resetAt).toLocaleString() : 'not scheduled'}</p>
        <p>Last provider check {data.lastReconciledAt ? new Date(data.lastReconciledAt).toLocaleString() : 'not available'}</p>
      </section>}
  </div>;
}

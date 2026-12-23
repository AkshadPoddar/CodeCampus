import { ArrowRight, Check, CircleDashed } from 'lucide-react';
import { Link } from 'react-router-dom';

const phases = [
  ['Project foundation', 'Application shell, API health, database configuration, documentation, and testing.'],
  ['Secure accounts', 'Student, placement coordinator, and administrator authentication and authorization.'],
  ['Problem library', 'Topic and difficulty filters, problem management, and protected test cases.'],
  ['Coding and judging', 'Java editing with Monaco, isolated execution, private submission history, and solved-problem tracking.'],
  ['Personal insights', 'Student analytics dashboard with topic progress, weakness analysis, recommendations, activity trends, and practice readiness.'],
  ['Focused preparation', 'Spaced repetition, independent placement preparation tracks, daily goals, and personalized study plans.'],
  ['Campus collaboration', 'Private college contests and placement coordinator tools.'],
  ['Launch preparation', 'Security review, optimization, deployment, and project documentation.'],
];

export function RoadmapPage() {
  return (
    <div className="page-container roadmap-page">
      <div className="eyebrow">BUILDING WITH INTENTION</div>
      <h1>The road to CodeCampus.</h1>
      <p className="page-description">Sign in to browse problems, edit Java, and review your submissions. Execution availability depends on the configured judge.</p>
      <div className="roadmap-list">
        {phases.map(([name, description], index) => (
          <article className={`roadmap-item ${index < 6 ? 'current' : ''}`} key={name}>
            <span className="roadmap-icon">{index < 6 ? <Check size={20} aria-hidden="true" /> : <CircleDashed size={20} aria-hidden="true" />}</span>
            <div><div className="roadmap-label">PHASE {index + 1} <span>{index < 6 ? 'Available' : 'Planned'}</span></div><h2>{name}</h2><p>{description}</p></div>
          </article>
        ))}
      </div>
      <p className="roadmap-footnote">Sign in to browse published problems. Assessment tools are planned for a later release.</p>
      <Link to="/" className="button-text">Back to overview <ArrowRight size={16} aria-hidden="true" /></Link>
    </div>
  );
}

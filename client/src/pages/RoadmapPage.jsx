import { ArrowRight, Check, CircleDashed } from 'lucide-react';
import { Link } from 'react-router-dom';

const phases = [
  ['Project foundation', 'Application shell, API health, database configuration, documentation, and testing.'],
  ['Secure accounts', 'Student, placement coordinator, and administrator authentication and authorization.'],
  ['Problem library', 'Topic and difficulty filters, problem management, and protected test cases.'],
  ['Coding and judging', 'Monaco Editor and isolated Judge0 execution, starting with Java.'],
  ['Personal insights', 'Student dashboard, submission history, progress analytics, and DSA weakness analysis.'],
  ['Focused preparation', 'Spaced repetition, company-style preparation tracks, and assessment simulation.'],
  ['Campus collaboration', 'Private college contests and placement coordinator tools.'],
  ['Launch preparation', 'Security review, optimization, deployment, and project documentation.'],
];

export function RoadmapPage() {
  return (
    <div className="page-container roadmap-page">
      <div className="eyebrow">BUILDING WITH INTENTION</div>
      <h1>The road to CodeCampus.</h1>
      <p className="page-description">One useful step at a time. This release introduces the platform foundation; the learning and assessment modules below are planned.</p>
      <div className="roadmap-list">
        {phases.map(([name, description], index) => (
          <article className={`roadmap-item ${index === 0 ? 'current' : ''}`} key={name}>
            <span className="roadmap-icon">{index === 0 ? <Check size={20} aria-hidden="true" /> : <CircleDashed size={20} aria-hidden="true" />}</span>
            <div><div className="roadmap-label">PHASE {index + 1} <span>{index === 0 ? 'Foundation release' : 'Planned'}</span></div><h2>{name}</h2><p>{description}</p></div>
          </article>
        ))}
      </div>
      <p className="roadmap-footnote">Upcoming modules are listed for transparency. Practice and assessment tools are not available in this foundation release.</p>
      <Link to="/" className="button-text">Back to overview <ArrowRight size={16} aria-hidden="true" /></Link>
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChartNoAxesColumnIncreasing, Focus, Gauge, Lightbulb, ListChecks, Target } from 'lucide-react';
import { ProblemBadge, TopicTags } from '../problems/ProblemUi.jsx';
import { calendarLabel, percent, scoreLabel, titleCase, topicUrl } from '../../utils/analytics.js';
import { displayLabel } from '../../utils/problems.js';

export function DifficultyProgress({ rows, lifetime }) {
  return <section className="analytics-panel" aria-labelledby="difficulty-title">
    <div className="analytics-section-header"><div>
      <h2 id="difficulty-title"><ChartNoAxesColumnIncreasing aria-hidden="true" size={19} /> Difficulty progress</h2>
      <p>Completion across the published catalog</p>
    </div></div>
    <ul className="analytics-difficulty">
      {rows.map((row) => <li key={row.difficulty}>
        <div><ProblemBadge value={row.difficulty} /><strong>{row.completedProblems} / {row.availableProblems}</strong></div>
        <progress className={`analytics-progress analytics-progress--${row.difficulty}`} max={100} value={row.completionPercentage ?? 0}
          aria-label={`${displayLabel(row.difficulty)} published catalog completion`} />
        <div className="analytics-muted"><span>{row.availableProblems ? `${row.remainingProblems} remaining` : 'No published problems'}</span>
          <span>{lifetime[row.difficulty]} lifetime completed</span></div>
      </li>)}
    </ul>
  </section>;
}

const topicViews = [
  ['all', 'All topics'], ['weak', 'Weak'], ['needs-improvement', 'Needs Improvement'], ['proficient', 'Proficient'],
  ['strong', 'Strong'], ['insufficient-data', 'Insufficient Data'], ['not-started', 'Not Started'],
];
const topicScoreLabel = (topic) => scoreLabel(topic.displayScore ?? topic.score);

function TopicRow({ topic, evidence }) {
  const minimum = topic.evidenceRequirements ?? { attemptedProblems: evidence.problems, eligibleSubmissions: evidence.attempts };
  return <details className="analytics-topic">
    <summary>
      <span className="analytics-topic-name">{topic.label}</span>
      <span className={`analytics-topic-status analytics-topic-status--${topic.status}`}>{titleCase(topic.status)}</span>
      <span><small>Score</small>{topicScoreLabel(topic)}</span>
      <span><small>Accuracy</small>{percent(topic.accuracy)}</span>
      <span><small>Coverage</small>{percent(topic.coverage)}</span>
    </summary>
    <div className="analytics-topic-evidence">
      <ul>{topic.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      <dl>
        <div><dt>Evidence</dt><dd>{topic.score == null
          ? `${topic.attemptedProblems} of ${minimum.attemptedProblems} distinct problems · ${topic.eligibleSubmissions} of ${minimum.eligibleSubmissions} eligible submissions`
          : `${topic.attemptedProblems} distinct problems · ${topic.eligibleSubmissions} eligible submissions`}</dd></div>
        <div><dt>Confidence</dt><dd>{titleCase(topic.confidence)}</dd></div>
        <div><dt>Catalog</dt><dd>{topic.publishedCompletedProblems} of {topic.availableProblems} published problems completed</dd></div>
        <div><dt>First-attempt success</dt><dd>{percent(topic.firstAttemptSuccessRate)}</dd></div>
        <div><dt>Average attempts to first success</dt><dd>{scoreLabel(topic.averageAttemptsToFirstSuccess)}</dd></div>
        <div><dt>Recent accuracy</dt><dd>{percent(topic.recentAccuracy)} · {topic.recentAttempts} submissions</dd></div>
        <div><dt>Last practiced</dt><dd>{topic.lastPracticedDate ? calendarLabel(topic.lastPracticedDate) : '—'}</dd></div>
      </dl>
      {topic.catalogLimited && !topic.evidenceRequirements && <p>The current catalog has fewer than {minimum.attemptedProblems} problems in this topic.</p>}
      {topic.improvementSuggestion && <p>{topic.improvementSuggestion}</p>}
      {topic.availableProblems !== 0 && <Link className="problem-link" to={topicUrl(topic.topic)}>
        Practice {topic.label} <ArrowRight size={15} aria-hidden="true" />
      </Link>}
    </div>
  </details>;
}

export function TopicAnalysis({ topics, assessment }) {
  const [filter, setFilter] = useState('all');
  const [expanded, setExpanded] = useState(false);
  const topicMap = new Map(topics.map((topic) => [topic.topic, topic]));
  const strongest = topicMap.get(assessment.strongest);
  const lowest = topicMap.get(assessment.lowestAssessed ?? assessment.weakest);
  const visible = filter === 'all' ? [...topics].sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
    : assessment.groups[filter].map((id) => topicMap.get(id));
  return <section className="analytics-panel" id="topics" aria-labelledby="topics-title">
    <div className="analytics-section-header"><div>
      <h2 id="topics-title"><Focus aria-hidden="true" size={19} /> Topic performance</h2>
      <p>Weakness analysis from accuracy, coverage, first attempts, and the last {assessment.recentDays} days.</p>
    </div></div>
    {strongest ? <dl className="analytics-topic-highlights">
      <div><dt>Strongest assessed topic</dt><dd><Link to={topicUrl(strongest.topic)}>{strongest.label}</Link><span>{topicScoreLabel(strongest)} / 100</span></dd></div>
      <div><dt>Lowest assessed topic</dt><dd><Link to={topicUrl(lowest.topic)}>{lowest.label}</Link><span>{topicScoreLabel(lowest)} / 100</span></dd></div>
    </dl> : <p className="analytics-callout">Complete more problems to unlock personalized topic analysis.</p>}
    <label className="analytics-select">Assessment status
      <select value={filter} onChange={(event) => { setFilter(event.target.value); setExpanded(false); }}>
        {topicViews.map(([value, label]) => <option key={value} value={value}>
          {label} ({value === 'all' ? topics.length : assessment.groups[value].length})
        </option>)}
      </select>
    </label>
    {visible.length ? <div className="analytics-topic-list">
      {(expanded ? visible : visible.slice(0, 6)).map((topic) => <TopicRow key={topic.topic} topic={topic} evidence={assessment.evidence} />)}
    </div> : <p className="analytics-muted">No topics in this assessment group yet.</p>}
    {visible.length > 6 && <button className="problem-link analytics-more-topics" type="button"
      onClick={() => setExpanded((current) => !current)}>{expanded ? 'Show fewer topics' : `Show all ${visible.length} topics`}</button>}
  </section>;
}

export function Recommendations({ items, topics }) {
  const [expanded, setExpanded] = useState(false);
  const catalog = topics.map(({ topic, label }) => ({ id: topic, label }));
  return <section className="analytics-panel" id="recommendations" aria-labelledby="recommendations-title">
    <div className="analytics-section-header"><div>
      <h2 id="recommendations-title"><Lightbulb aria-hidden="true" size={19} /> Recommended practice</h2>
      <p>Published problems selected from your topic evidence.</p>
    </div></div>
    {items.length ? <ul className="analytics-recommendations">
      {(expanded ? items : items.slice(0, 4)).map((item) => <li key={item.problemId}>
        <div className="analytics-recommendation-meta"><span>{titleCase(item.category)}</span><ProblemBadge value={item.difficulty} /></div>
        <h3>{item.problemNumber}. {item.title}</h3>
        <TopicTags topics={item.topics} catalog={catalog} />
        <p>{item.reason}</p>
        <div className="analytics-recommendation-meta">
          {item.previouslyAttempted ? <span>Previously attempted</span> : <span>New problem</span>}
          <Link className="problem-link" aria-label={`Practice ${item.title}`} to={`/problems/${item.slug}`}>Practice <ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
      </li>)}
    </ul> : <div className="analytics-callout"><p>No suitable unfinished problems are available right now. Explore other topics in the problem library.</p>
      <Link className="problem-link" to="/problems">Browse problems</Link></div>}
    {items.length > 4 && <button className="problem-link analytics-more-topics" type="button"
      onClick={() => setExpanded((current) => !current)}>{expanded ? 'Show fewer recommendations' : `Show all ${items.length} recommendations`}</button>}
  </section>;
}

const readinessComponents = {
  topicCompetency: 'Topic competency', practiceAccuracy: 'Practice accuracy', difficultyProgress: 'Difficulty progress',
  consistency: '30-day consistency', practiceBreadth: 'Practice breadth',
};

export function ReadinessIndicator({ readiness }) {
  return <section className="analytics-panel" id="readiness" aria-labelledby="readiness-title">
    <div className="analytics-section-header"><div><h2 id="readiness-title"><Gauge aria-hidden="true" size={19} /> Practice readiness</h2>
      <p>{readiness.disclaimer}</p></div></div>
    <div className="analytics-readiness-summary">
      <Target aria-hidden="true" size={20} />
      {readiness.score == null ? <strong>Insufficient practice data.</strong>
        : <strong>{scoreLabel(readiness.displayScore ?? readiness.score)} / 100 <span>{titleCase(readiness.status)}</span></strong>}
      <span>{titleCase(readiness.confidence)} confidence · {readiness.evidence.assessedTopics} assessed topics</span>
    </div>
    <div className="analytics-readiness-grid">
      <dl className="analytics-readiness-components">
        {Object.entries(readinessComponents).map(([key, label]) => <div key={key}>
          <dt>{label} <small>{percent(readiness.weights[key] * 100)} weight</small></dt>
          <dd>{scoreLabel(readiness.components[key])}{readiness.components[key] == null ? '' : ' / 100'}</dd>
          {readiness.components[key] != null && <progress className="analytics-progress" max={100} value={readiness.components[key]} aria-label={label} />}
        </div>)}
      </dl>
      <div className="analytics-readiness-evidence">
        <h3><ListChecks aria-hidden="true" size={17} /> Next steps</h3>
        <p>{readiness.assessmentCoverage.assessedTopics} of {readiness.assessmentCoverage.availableTopics} available foundational and intermediate topics assessed.</p>
        <ul>{readiness.suggestions.map((suggestion) => <li key={suggestion}>{suggestion}</li>)}</ul>
        <small>Methodology version {readiness.methodologyVersion}</small>
      </div>
    </div>
  </section>;
}

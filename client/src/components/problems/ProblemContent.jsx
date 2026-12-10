import { useState } from 'react';
import { Check, Clipboard } from 'lucide-react';
import { ProblemBadge, TopicTags } from './ProblemUi.jsx';

export function CodeBlock({ label, value }) {
  const [copyState, setCopyState] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopyState('Copied');
    } catch {
      setCopyState('Could not copy. Select the text to copy it manually.');
    }
  }
  return <div className="problem-code">
    <div className="problem-code-header">
      <span>{label}</span>
      <button type="button" className="problem-button" aria-label={`Copy ${label}`} onClick={copy}>
        {copyState === 'Copied' ? <Check size={15} aria-hidden="true" /> : <Clipboard size={15} aria-hidden="true" />}
        {copyState === 'Copied' ? 'Copied' : 'Copy'}
      </button>
    </div>
    {value ? <pre tabIndex={0} aria-label={label}><code>{value}</code></pre> : <p className="problem-code-empty">Empty</p>}
    {copyState && <p className={copyState === 'Copied' ? 'sr-only' : 'problem-copy-message'} role="status">{copyState}</p>}
  </div>;
}

export function CaseContent({ item }) {
  return <>
    <div className="problem-code-grid">
      <CodeBlock label="Input" value={item.input} />
      <CodeBlock label="Expected output" value={item.expectedOutput} />
    </div>
    {item.explanation && <p className="problem-copy">{item.explanation}</p>}
  </>;
}

export function ProblemContent({ problem, topics, preview }) {
  return <>
    <header className="problem-page-heading problem-detail-heading">
      <div>
        <div className="problem-detail-meta"><span className="problem-number">Problem {problem.problemNumber}</span>
          <ProblemBadge value={problem.difficulty} />{preview && <span className="problem-badge">Administrator preview</span>}</div>
        <h1>{problem.title}</h1>
        <TopicTags topics={problem.topics} catalog={topics} />
      </div>
    </header>
    <div className="problem-detail-layout">
      <article aria-label="Problem statement" className="problem-panel problem-detail-main">
        <section><h2>Description</h2><p className="problem-copy">{problem.description || 'Description pending.'}</p></section>
        <section><h2>Input format</h2><p className="problem-copy">{problem.inputFormat || 'Input format pending.'}</p></section>
        <section><h2>Output format</h2><p className="problem-copy">{problem.outputFormat || 'Output format pending.'}</p></section>
        <section><h2>Constraints</h2>{problem.constraints.length
          ? <ul className="problem-constraints">{problem.constraints.map((constraint, index) =>
            <li key={index}>{constraint}</li>)}</ul> : <p>Constraints pending.</p>}</section>
        <section><h2>Sample test cases</h2>
          {problem.sampleTestCases.map((item, index) => <div className="problem-sample" key={item.order}>
            <h3>Sample {index + 1}</h3><CaseContent item={item} />
          </div>)}
          {!problem.sampleTestCases.length && <p>No sample test cases added yet.</p>}
        </section>
        {problem.hints.length > 0 && <details className="problem-hints">
          <summary>Hints ({problem.hints.length})</summary>
          <ul className="problem-constraints">{problem.hints.map((hint, index) => <li key={index}>{hint}</li>)}</ul>
        </details>}
      </article>
      <aside className="problem-panel problem-detail-side" aria-label="Language and execution details">
        <h2>Starter code</h2>
        <dl className="problem-limits">
          <div><dt>Language</dt><dd>{problem.supportedLanguages.includes('java') ? 'Java' : 'Pending'}</dd></div>
          <div><dt>Time limit</dt><dd>{problem.timeLimitMs} ms</dd></div>
          <div><dt>Memory limit</dt><dd>{problem.memoryLimitMb} MB</dd></div>
        </dl>
        <CodeBlock label="Java starter code" value={problem.starterCode.java} />
        <section className="problem-next-phase"><h3>Interactive editor and judging</h3>
          <p>Phase 4 will add the coding editor and automated judging. The execution limits above are proposed for that phase.</p></section>
      </aside>
    </div>
  </>;
}

import { useState } from 'react';
import { ArrowLeft, Lock, Plus } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AdminProblemForm, AdminTestCaseForm, PublicationChecklist } from '../components/problems/AdminProblemForms.jsx';
import { CaseContent } from '../components/problems/ProblemContent.jsx';
import { ProblemBadge, ProblemError, ProblemRequestState } from '../components/problems/ProblemUi.jsx';
import { useProblemMutation, useProblemResource } from '../hooks/useProblemRequest.js';
import { adminProblemsUrl, adminProblemUrl, testCasesUrl, topicsUrl } from '../services/problemService.js';
import { accessRedirect, safeLibrarySearch } from '../utils/problems.js';

function ManagementBackLink({ search }) {
  return <Link className="problem-link problem-icon-link" to={{ pathname: adminProblemsUrl, search }}>
    <ArrowLeft size={16} aria-hidden="true" /> Back to problem management
  </Link>;
}

function Editor({ initial, topics, returnSearch }) {
  const [problem, setProblem] = useState(initial);
  const [notice, setNotice] = useState('');
  const mutation = useProblemMutation();
  const navigate = useNavigate();
  const state = { librarySearch: returnSearch };
  const base = problem ? adminProblemUrl(problem.id) : adminProblemsUrl;
  const back = { pathname: adminProblemsUrl, search: returnSearch };

  function save(payload, markSaved) {
    setNotice('');
    void mutation.submit(problem ? 'patch' : 'post', base, payload, (updated) => {
      markSaved();
      if (!problem) {
        navigate(`${adminProblemUrl(updated.id)}/edit`, { replace: true, state });
        return;
      }
      setProblem(updated);
      setNotice('Draft saved.');
    });
  }

  if (accessRedirect(mutation.error)) return <ProblemError error={mutation.error} />;
  return <>
    <header className="problem-page-heading">
      <div>
        <h1>{problem ? problem.title : 'Create problem'}</h1>
        <p className="page-description">{problem
          ? `Problem ${problem.problemNumber} · /${problem.slug}`
          : 'Start with a title. You can complete the statement and test cases before publishing.'}</p>
      </div>
      {problem && <div className="problem-row-actions">
        <ProblemBadge value={problem.status} />
        <Link className="problem-button" to={`${base}/preview`} state={state}>Preview</Link>
        <Link className="problem-button" to={`${base}/test-cases`} state={state}>
          {problem.status === 'draft' ? 'Manage test cases' : 'View test cases'}
        </Link>
      </div>}
    </header>
    {notice && <p className="auth-message" role="status">{notice}</p>}
    <div className="problem-edit-layout">
      {(!problem || problem.status === 'draft') ?
        <AdminProblemForm problem={problem} topics={topics} mutation={mutation} onSave={save} onCancel={() => navigate(back)} /> :
        <p className="problem-panel problem-state">Move this problem to draft to edit it.</p>}
      {problem && <PublicationChecklist publication={problem.publication} />}
    </div>
  </>;
}

export function AdminProblemEditor({ create = false }) {
  const { id } = useParams();
  const search = safeLibrarySearch(useLocation().state?.librarySearch);
  const resource = useProblemResource(create ? null : adminProblemUrl(id));
  const topics = useProblemResource(topicsUrl);
  const pending = !topics.data ? topics : !create && !resource.data ? resource : null;
  return <div className="page-container problem-page">
    <ManagementBackLink search={search} />
    {pending ? <ProblemRequestState resource={pending} loading="Loading problem editor…" /> :
      <Editor key={id ?? 'new'} initial={resource.data} topics={topics.data.topics} returnSearch={search} />}
  </div>;
}

function CaseGroup({ visibility, items, editable, busy, onEdit, onDelete }) {
  const hidden = visibility === 'hidden';
  return <section className={`problem-case-group ${hidden ? 'problem-case-group--hidden' : ''}`}>
    <h2>{hidden && <Lock size={18} aria-hidden="true" />}{hidden ? 'Hidden test cases' : 'Sample test cases'} ({items.length})</h2>
    <p>{hidden ? 'Private cases for the future judging system.' : 'These cases are visible to students after publication.'}</p>
    {items.length ? items.map((item) => <details className="problem-panel problem-case" key={item.id}>
      <summary>{hidden ? 'Hidden case' : 'Sample case'} · Order {item.order}</summary>
      <CaseContent item={item} />
      {editable && <div className="problem-row-actions">
        <button className="problem-button" type="button" disabled={busy} onClick={() => onEdit(item)}>Edit</button>
        <button className="problem-button problem-danger" type="button" disabled={busy} onClick={() => onDelete(item)}>Delete</button>
      </div>}
    </details>) : <p className="problem-panel problem-state">No {visibility} cases added yet.</p>}
  </section>;
}

function CaseManager({ data, onUpdated, librarySearch }) {
  const [selection, setSelection] = useState(null);
  const mutation = useProblemMutation();
  const { problem, items } = data;
  const editable = problem.status === 'draft';
  const base = testCasesUrl(problem.id);
  const item = selection === 'new' ? undefined : selection;

  function remove(testCase) {
    if (window.confirm(`Delete the ${testCase.visibility} test case at order ${testCase.order}?`)) {
      void mutation.submit('delete', `${base}/${testCase.id}`, undefined, onUpdated);
    }
  }

  if (accessRedirect(mutation.error)) return <ProblemError error={mutation.error} />;
  return <>
    <header className="problem-page-heading">
      <div><h1>{problem.title}</h1><p className="page-description">Test case management</p></div>
      <div className="problem-row-actions">
        <ProblemBadge value={problem.status} />
        {editable && <Link to={`${adminProblemUrl(problem.id)}/edit`} state={{ librarySearch }} className="problem-button">Edit draft</Link>}
        {editable && <button className="button-primary" type="button" disabled={mutation.pending || selection === 'new'}
          onClick={() => setSelection('new')}><Plus size={17} aria-hidden="true" /> Add test case</button>}
      </div>
    </header>
    {!editable && <p className="problem-panel problem-state">Move this problem to draft to change its test cases.</p>}
    <ProblemError error={mutation.error} />
    {editable && selection && <AdminTestCaseForm key={item?.id ?? 'new'} item={item} items={items} mutation={mutation}
      onCancel={() => setSelection(null)} onSave={(body) => {
        void mutation.submit(item ? 'patch' : 'post', item ? `${base}/${item.id}` : base, body, onUpdated);
      }} />}
    <div className="problem-case-grid">
      {['sample', 'hidden'].map((visibility) => <CaseGroup key={visibility} visibility={visibility}
        items={items.filter((testCase) => testCase.visibility === visibility)} editable={editable} busy={mutation.pending}
        onEdit={setSelection} onDelete={remove} />)}
    </div>
  </>;
}

export function ManageTestCasesPage() {
  const { id } = useParams();
  const search = safeLibrarySearch(useLocation().state?.librarySearch);
  const resource = useProblemResource(testCasesUrl(id));
  return <div className="page-container problem-page">
    <ManagementBackLink search={search} />
    {resource.data ? <CaseManager key={id} data={resource.data} onUpdated={resource.retry} librarySearch={search} /> :
      <ProblemRequestState resource={resource} loading="Loading test cases…" />}
  </div>;
}

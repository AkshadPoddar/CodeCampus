import { ArrowLeft } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ProblemContent } from '../components/problems/ProblemContent.jsx';
import { ProblemRequestState } from '../components/problems/ProblemUi.jsx';
import { useProblemResource } from '../hooks/useProblemRequest.js';
import { adminProblemUrl, adminProblemsUrl, libraryUrl, topicsUrl } from '../services/problemService.js';
import { safeLibrarySearch } from '../utils/problems.js';
import { useAuth } from '../hooks/useAuth.js';
import { draftStorageKey } from '../hooks/useCodeDraft.js';
import { CodingWorkspace } from '../components/judge/CodingWorkspace.jsx';

export function ProblemDetailsPage({ preview = false }) {
  const { id, slug } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const base = preview ? adminProblemsUrl : libraryUrl;
  const url = preview ? `${adminProblemUrl(id)}/preview` : `${libraryUrl}/${encodeURIComponent(slug)}`;
  const problem = useProblemResource(url);
  const topics = useProblemResource(topicsUrl);
  const draftKey = !preview && user?.role === 'student' && problem.data?.id
    ? draftStorageKey(user.id, problem.data.id, problem.data.revision) : null;
  return <div className="page-container problem-page">
    <Link to={{ pathname: base, search: safeLibrarySearch(location.state?.librarySearch) }}
      className="problem-link problem-icon-link">
      <ArrowLeft size={16} aria-hidden="true" />{preview ? 'Back to problem management' : 'Back to problem library'}
    </Link>
    {problem.data ? <ProblemContent key={url} problem={problem.data} topics={topics.data?.topics ?? []} preview={preview}
      workspace={draftKey ? <CodingWorkspace key={draftKey} draftKey={draftKey} problem={problem.data} /> : null} />
      : <ProblemRequestState resource={problem} loading="Loading problem…" />}
  </div>;
}

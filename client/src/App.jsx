import { Route, Routes, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { AppLayout } from './layouts/AppLayout.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { RoadmapPage } from './pages/RoadmapPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { AuthProvider } from './context/AuthProvider.jsx';
import { GuestRoute, ProtectedRoute } from './components/AuthRoutes.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { UnauthorizedPage } from './pages/UnauthorizedPage.jsx';
import { ProblemsPage } from './pages/ProblemsPage.jsx';
import { ProblemDetailsPage } from './pages/ProblemDetailsPage.jsx';
import { AdminProblemEditor, ManageTestCasesPage } from './pages/AdminProblemPages.jsx';
import { JudgeUsagePage, SubmissionDetailsPage, SubmissionsPage } from './pages/JudgePages.jsx';

const StudentRevisionsPage = lazy(() => import('./pages/StudentRevisionsPage.jsx').then((module) => ({ default: module.StudentRevisionsPage })));
const StudentTracksPage = lazy(() => import('./pages/StudentTracksPage.jsx').then((module) => ({ default: module.StudentTracksPage })));
const StudyPlanPage = lazy(() => import('./pages/StudyPlanPage.jsx').then((module) => ({ default: module.StudyPlanPage })));
const AdminTracksPage = lazy(() => import('./pages/AdminTracksPage.jsx').then((module) => ({ default: module.AdminTracksPage })));
const StudentInstitutions = lazy(() => import('./pages/StudentPhase7.jsx').then((module) => ({ default: module.StudentInstitutions })));
const StudentAssessments = lazy(() => import('./pages/StudentPhase7.jsx').then((module) => ({ default: module.StudentAssessments })));
const StudentAssessmentDetail = lazy(() => import('./pages/StudentPhase7.jsx').then((module) => ({ default: module.StudentAssessmentDetail })));
const StudentResult = lazy(() => import('./pages/StudentPhase7.jsx').then((module) => ({ default: module.StudentResult })));
const StudentLeaderboard = lazy(() => import('./pages/StudentPhase7.jsx').then((module) => ({ default: module.StudentLeaderboard })));
const AssessmentWorkspace = lazy(() => import('./pages/AssessmentWorkspace.jsx').then((module) => ({ default: module.AssessmentWorkspace })));
const CoordinatorDashboard = lazy(() => import('./pages/CoordinatorPhase7.jsx').then((module) => ({ default: module.CoordinatorDashboard })));
const CoordinatorScopeGate = lazy(() => import('./pages/CoordinatorPhase7.jsx').then((module) => ({ default: module.CoordinatorScopeGate })));
const CoordinatorBatches = lazy(() => import('./pages/CoordinatorPhase7.jsx').then((module) => ({ default: module.CoordinatorBatches })));
const CoordinatorBatchDetail = lazy(() => import('./pages/CoordinatorPhase7.jsx').then((module) => ({ default: module.CoordinatorBatchDetail })));
const CoordinatorStudents = lazy(() => import('./pages/CoordinatorPhase7.jsx').then((module) => ({ default: module.CoordinatorStudents })));
const CoordinatorStudentDetail = lazy(() => import('./pages/CoordinatorPhase7.jsx').then((module) => ({ default: module.CoordinatorStudentDetail })));
const CoordinatorAssessments = lazy(() => import('./pages/StaffAssessments.jsx').then((module) => ({ default: module.CoordinatorAssessments })));
const AssessmentEditor = lazy(() => import('./pages/StaffAssessments.jsx').then((module) => ({ default: module.AssessmentEditor })));
const StaffResults = lazy(() => import('./pages/StaffAssessments.jsx').then((module) => ({ default: module.StaffResults })));
const AdminInstitutions = lazy(() => import('./pages/AdminPhase7.jsx').then((module) => ({ default: module.AdminInstitutions })));
const AdminInstitutionDetail = lazy(() => import('./pages/AdminPhase7.jsx').then((module) => ({ default: module.AdminInstitutionDetail })));

function Phase6Route({ children }) {
  return <Suspense fallback={<p className="page-container problem-state" role="status">Loading page…</p>}>{children}</Suspense>;
}
function Phase7Route({ children, coordinatorScope = false }) {
  const { pathname } = useLocation();
  return <Suspense key={pathname} fallback={<p className="page-container problem-state" role="status">Loading page…</p>}>
    {coordinatorScope ? <CoordinatorScopeGate>{children}</CoordinatorScopeGate> : children}
  </Suspense>;
}

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<LandingPage />} />
          <Route path="roadmap" element={<RoadmapPage />} />
          <Route element={<GuestRoute />}>
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
          </Route>
          {['student', 'admin'].map((role) => (
            <Route key={role} element={<ProtectedRoute role={role} />}>
              <Route path={`${role}/dashboard`} element={<DashboardPage key={role} role={role} />} />
            </Route>
          ))}
          <Route element={<ProtectedRoute />}>
            <Route path="unauthorized" element={<UnauthorizedPage />} />
            <Route path="problems" element={<ProblemsPage />} />
            <Route path="problems/:slug" element={<ProblemDetailsPage />} />
          </Route>
          <Route element={<ProtectedRoute role="student" />}>
            <Route path="student/institutions" element={<Phase7Route><StudentInstitutions /></Phase7Route>} />
            <Route path="student/assessments" element={<Phase7Route><StudentAssessments /></Phase7Route>} />
            <Route path="student/assessments/:assessmentId" element={<Phase7Route><StudentAssessmentDetail /></Phase7Route>} />
            <Route path="student/assessments/:assessmentId/leaderboard" element={<Phase7Route><StudentLeaderboard /></Phase7Route>} />
            <Route path="student/assessment-attempts/:attemptId" element={<Phase7Route><AssessmentWorkspace /></Phase7Route>} />
            <Route path="student/assessment-attempts/:attemptId/result" element={<Phase7Route><StudentResult /></Phase7Route>} />
            <Route path="student/revisions" element={<Phase6Route><StudentRevisionsPage /></Phase6Route>} />
            <Route path="student/placement-tracks" element={<Phase6Route><StudentTracksPage /></Phase6Route>} />
            <Route path="student/study-plan" element={<Phase6Route><StudyPlanPage /></Phase6Route>} />
            <Route path="submissions" element={<SubmissionsPage />} />
            <Route path="submissions/:id" element={<SubmissionDetailsPage />} />
          </Route>
          <Route element={<ProtectedRoute role="coordinator" />}>
            <Route path="coordinator/dashboard" element={<Phase7Route><CoordinatorDashboard /></Phase7Route>} />
            <Route path="coordinator/institutions/:institutionId/batches" element={<Phase7Route coordinatorScope><CoordinatorBatches /></Phase7Route>} />
            <Route path="coordinator/institutions/:institutionId/batches/:batchId" element={<Phase7Route coordinatorScope><CoordinatorBatchDetail /></Phase7Route>} />
            <Route path="coordinator/institutions/:institutionId/students" element={<Phase7Route coordinatorScope><CoordinatorStudents /></Phase7Route>} />
            <Route path="coordinator/institutions/:institutionId/students/:studentId" element={<Phase7Route coordinatorScope><CoordinatorStudentDetail /></Phase7Route>} />
            <Route path="coordinator/institutions/:institutionId/assessments" element={<Phase7Route coordinatorScope><CoordinatorAssessments /></Phase7Route>} />
            <Route path="coordinator/institutions/:institutionId/assessments/new" element={<Phase7Route coordinatorScope><AssessmentEditor create /></Phase7Route>} />
            <Route path="coordinator/institutions/:institutionId/assessments/:assessmentId/edit" element={<Phase7Route coordinatorScope><AssessmentEditor /></Phase7Route>} />
            <Route path="coordinator/institutions/:institutionId/assessments/:assessmentId/results" element={<Phase7Route coordinatorScope><StaffResults /></Phase7Route>} />
          </Route>
          <Route element={<ProtectedRoute role="admin" />}>
            <Route path="admin/institutions" element={<Phase7Route><AdminInstitutions /></Phase7Route>} />
            <Route path="admin/institutions/:institutionId" element={<Phase7Route><AdminInstitutionDetail /></Phase7Route>} />
            <Route path="admin/institutions/:institutionId/assessments/:assessmentId/results" element={<Phase7Route><StaffResults role="admin" /></Phase7Route>} />
            <Route path="admin/placement-tracks" element={<Phase6Route><AdminTracksPage /></Phase6Route>} />
            <Route path="admin/judge/usage" element={<JudgeUsagePage />} />
            <Route path="admin/problems" element={<ProblemsPage administrator />} />
            <Route path="admin/problems/new" element={<AdminProblemEditor create />} />
            <Route path="admin/problems/:id/edit" element={<AdminProblemEditor />} />
            <Route path="admin/problems/:id/test-cases" element={<ManageTestCasesPage />} />
            <Route path="admin/problems/:id/preview" element={<ProblemDetailsPage preview />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}

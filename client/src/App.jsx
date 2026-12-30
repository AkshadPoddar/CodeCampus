import { Route, Routes, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { AppLayout } from './layouts/AppLayout.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { AuthProvider } from './context/AuthProvider.jsx';
import { GuestRoute, ProtectedRoute } from './components/AuthRoutes.jsx';
import { RouteLoading } from './components/RouteBoundary.jsx';
import { deferredComponent } from './components/deferredComponent.js';
import { useAuth } from './hooks/useAuth.js';
import { UnauthorizedPage } from './pages/UnauthorizedPage.jsx';
import { ProblemDetailsPage } from './pages/ProblemDetailsPage.jsx';

function deferredPage(load, exportName) {
  return deferredComponent(load, RouteLoading, exportName);
}

const RoadmapPage = deferredPage(() => import('./pages/RoadmapPage.jsx'), 'RoadmapPage');
const LoginPage = deferredPage(() => import('./pages/LoginPage.jsx'), 'LoginPage');
const RegisterPage = deferredPage(() => import('./pages/RegisterPage.jsx'), 'RegisterPage');
const StudentDashboardPage = deferredPage(() => import('./pages/StudentDashboardPage.jsx'), 'StudentDashboardPage');
const DashboardPage = deferredPage(() => import('./pages/DashboardPage.jsx'), 'DashboardPage');
const ProblemsPage = deferredPage(() => import('./pages/ProblemsPage.jsx'), 'ProblemsPage');
const AdminProblemEditor = deferredPage(() => import('./pages/AdminProblemPages.jsx'), 'AdminProblemEditor');
const ManageTestCasesPage = deferredPage(() => import('./pages/AdminProblemPages.jsx'), 'ManageTestCasesPage');
const SubmissionsPage = deferredPage(() => import('./pages/JudgePages.jsx'), 'SubmissionsPage');
const SubmissionDetailsPage = deferredPage(() => import('./pages/JudgePages.jsx'), 'SubmissionDetailsPage');
const JudgeUsagePage = deferredPage(() => import('./pages/JudgeUsagePage.jsx'), 'JudgeUsagePage');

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
const CoordinatorScopeGate = lazy(() => import('./components/phase7/CoordinatorScopeGate.jsx').then((module) => ({ default: module.CoordinatorScopeGate })));
const CoordinatorBatches = lazy(() => import('./pages/CoordinatorPhase7.jsx').then((module) => ({ default: module.CoordinatorBatches })));
const CoordinatorBatchDetail = lazy(() => import('./pages/CoordinatorPhase7.jsx').then((module) => ({ default: module.CoordinatorBatchDetail })));
const CoordinatorStudents = lazy(() => import('./pages/CoordinatorPhase7.jsx').then((module) => ({ default: module.CoordinatorStudents })));
const CoordinatorStudentDetail = lazy(() => import('./pages/CoordinatorPhase7.jsx').then((module) => ({ default: module.CoordinatorStudentDetail })));
const CoordinatorAssessments = lazy(() => import('./pages/StaffAssessmentList.jsx').then((module) => ({ default: module.CoordinatorAssessments })));
const AssessmentEditor = lazy(() => import('./pages/StaffAssessments.jsx').then((module) => ({ default: module.AssessmentEditor })));
const StaffResults = lazy(() => import('./pages/StaffAssessments.jsx').then((module) => ({ default: module.StaffResults })));
const AdminInstitutions = lazy(() => import('./pages/AdminPhase7.jsx').then((module) => ({ default: module.AdminInstitutions })));
const AdminInstitutionDetail = lazy(() => import('./pages/AdminPhase7.jsx').then((module) => ({ default: module.AdminInstitutionDetail })));

function StudentDashboardRoute() {
  const { user } = useAuth();
  return <StudentDashboardPage key={user.id} user={user} />;
}

function Phase7Route({ children, coordinatorScope = false }) {
  const { pathname } = useLocation();
  return <Suspense key={pathname} fallback={<RouteLoading />}>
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
          <Route element={<ProtectedRoute role="admin" />}>
            <Route path="admin/dashboard" element={<DashboardPage role="admin" />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="unauthorized" element={<UnauthorizedPage />} />
            <Route path="problems" element={<ProblemsPage />} />
            <Route path="problems/:slug" element={<ProblemDetailsPage />} />
          </Route>
          <Route element={<ProtectedRoute role="student" />}>
            <Route path="student/dashboard" element={<StudentDashboardRoute />} />
            <Route path="student/institutions" element={<Phase7Route><StudentInstitutions /></Phase7Route>} />
            <Route path="student/assessments" element={<Phase7Route><StudentAssessments /></Phase7Route>} />
            <Route path="student/assessments/:assessmentId" element={<Phase7Route><StudentAssessmentDetail /></Phase7Route>} />
            <Route path="student/assessments/:assessmentId/leaderboard" element={<Phase7Route><StudentLeaderboard /></Phase7Route>} />
            <Route path="student/assessment-attempts/:attemptId" element={<Phase7Route><AssessmentWorkspace /></Phase7Route>} />
            <Route path="student/assessment-attempts/:attemptId/result" element={<Phase7Route><StudentResult /></Phase7Route>} />
            <Route path="student/revisions" element={<StudentRevisionsPage />} />
            <Route path="student/placement-tracks" element={<StudentTracksPage />} />
            <Route path="student/study-plan" element={<StudyPlanPage />} />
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
            <Route path="admin/placement-tracks" element={<AdminTracksPage />} />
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

import { Route, Routes } from 'react-router-dom';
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

function Phase6Route({ children }) {
  return <Suspense fallback={<p className="page-container problem-state" role="status">Loading page…</p>}>{children}</Suspense>;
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
          {['student', 'coordinator', 'admin'].map((role) => (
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
            <Route path="student/revisions" element={<Phase6Route><StudentRevisionsPage /></Phase6Route>} />
            <Route path="student/placement-tracks" element={<Phase6Route><StudentTracksPage /></Phase6Route>} />
            <Route path="student/study-plan" element={<Phase6Route><StudyPlanPage /></Phase6Route>} />
            <Route path="submissions" element={<SubmissionsPage />} />
            <Route path="submissions/:id" element={<SubmissionDetailsPage />} />
          </Route>
          <Route element={<ProtectedRoute role="admin" />}>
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

import { Route, Routes } from 'react-router-dom';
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
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}

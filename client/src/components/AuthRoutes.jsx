import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { dashboardPath } from '../utils/auth.js';

function SessionStatus() {
  return <div className="page-container account-page"><p role="status">Checking your session…</p></div>;
}

export function ProtectedRoute({ role }) {
  const { user, isInitializing, isSigningOut } = useAuth();
  if (isInitializing || isSigningOut) return <SessionStatus />;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to="/unauthorized" replace />;
  return <Outlet key={user.id} />;
}

export function GuestRoute() {
  const { user, isInitializing, isSigningOut } = useAuth();
  if (isInitializing || isSigningOut) return <SessionStatus />;
  if (user) return <Navigate to={dashboardPath(user.role)} replace />;
  return <Outlet />;
}

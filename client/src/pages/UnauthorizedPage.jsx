import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { dashboardPath } from '../utils/auth.js';

export function UnauthorizedPage() {
  const { user } = useAuth();
  return (
    <div className="page-container not-found">
      <h1>Access denied</h1>
      <p className="page-description">Your account does not have permission to open that dashboard.</p>
      <Link className="button-primary" to={dashboardPath(user.role)}>Back to my dashboard</Link>
    </div>
  );
}

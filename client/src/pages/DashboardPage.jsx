import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { protectedApi } from '../services/api.js';
import { authRequestError, dashboardPath } from '../utils/auth.js';

const dashboards = {
  student: { title: 'Student dashboard', future: 'Coding practice, submission history, and placement preparation will be added in future phases.' },
  coordinator: { title: 'Placement coordinator dashboard', future: 'College assessments, private contests, and student performance reports will be added in future phases.' },
  admin: { title: 'Administrator dashboard', future: 'User, problem, and platform management will be added in future phases.' },
};

export function DashboardPage({ role }) {
  const { updateUser } = useAuth();
  const [result, setResult] = useState({});
  const { title, future } = dashboards[role];

  useEffect(() => {
    // useEffect cleanup cancels both the dashboard request and a follow-up role check.
    const controller = new AbortController();
    async function load() {
      try {
        const response = await protectedApi.get(dashboardPath(role), { signal: controller.signal });
        if (!controller.signal.aborted) setResult({ user: response.data.data.user });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error.response?.status === 403) {
          try {
            const response = await protectedApi.get('/auth/me', { signal: controller.signal });
            if (!controller.signal.aborted) updateUser(response.data.data.user);
          } catch (profileError) {
            if (!controller.signal.aborted) setResult({ error: authRequestError(profileError, 'Could not load your account.') });
            return;
          }
        }
        if (!controller.signal.aborted) setResult({ error: authRequestError(error, 'Could not load the dashboard.') });
      }
    }
    void load();
    return () => controller.abort();
  }, [role, updateUser]);

  const user = result.user;
  return (
    <div className="page-container account-page dashboard-page">
      <section className="account-card" aria-labelledby="dashboard-title">
        <h1 id="dashboard-title">{title}</h1>
        <p className="page-description">{future}</p>
        {result.error && <p className="auth-message auth-error" role="alert">{result.error}</p>}
        {!user && !result.error && <p className="auth-message" role="status">Loading your account…</p>}
        {user && <dl className="dashboard-profile">
          <div><dt>Name</dt><dd>{user.fullName}</dd></div>
          <div><dt>Email</dt><dd>{user.email}</dd></div>
          {user.college && <div><dt>College</dt><dd>{user.college}</dd></div>}
          {user.department && <div><dt>Department</dt><dd>{user.department}</dd></div>}
          {user.graduationYear && <div><dt>Graduation year</dt><dd>{user.graduationYear}</dd></div>}
        </dl>}
      </section>
    </div>
  );
}

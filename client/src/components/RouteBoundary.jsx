import { Component, Suspense } from 'react';
import { Link, useLocation } from 'react-router-dom';

export function RouteLoading({ message = 'Loading page…' }) {
  return <p className="page-container route-status" role="status">{message}</p>;
}

class RouteErrorBoundary extends Component {
  state = { failed: false, pathname: this.props.pathname };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps({ pathname }, state) {
    if (pathname !== state.pathname) return { failed: false, pathname };
    return null;
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <section className="page-container account-page">
      <h1>Page unavailable</h1>
      <p className="auth-message auth-error" role="alert">This page could not load. Reload the page to try again.</p>
      <div className="problem-row-actions dashboard-problem-actions">
        <button className="button-primary" type="button" onClick={() => window.location.reload()}>Reload page</button>
        <Link className="problem-button" to="/">Return to overview</Link>
      </div>
    </section>;
  }
}

export function RouteBoundary({ children }) {
  const { pathname } = useLocation();
  return <RouteErrorBoundary pathname={pathname}>
    <Suspense fallback={<RouteLoading />}>{children}</Suspense>
  </RouteErrorBoundary>;
}

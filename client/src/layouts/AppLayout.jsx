import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { ArrowUpRight, Code2, Menu, X } from 'lucide-react';
import { ApiStatus } from '../components/ApiStatus.jsx';
import { RouteBoundary } from '../components/RouteBoundary.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { dashboardPath } from '../utils/auth.js';

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, isInitializing, isSigningOut, logoutFailed, logout } = useAuth();
  const closeMenu = () => setMenuOpen(false);

  function signOut() {
    closeMenu();
    void logout();
  }

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">Skip to content</a>
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand" aria-label="CodeCampus home" onClick={closeMenu}>
            <span className="brand-icon"><Code2 size={23} strokeWidth={2.3} aria-hidden="true" /></span>
            <span>Code<span className="brand-light">Campus</span></span>
          </Link>
          <button className="menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="main-navigation"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
          <nav id="main-navigation" className={`navigation ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
            <NavLink to="/" end onClick={closeMenu}>Overview</NavLink>
            {user && <NavLink to="/problems" onClick={closeMenu}>Problems</NavLink>}
            {user?.role === 'student' && <NavLink to="/submissions" onClick={closeMenu}>Submissions</NavLink>}
            {user?.role === 'student' && <><NavLink to="/student/revisions" onClick={closeMenu}>Revisions</NavLink>
              <NavLink to="/student/institutions" onClick={closeMenu}>Institutions</NavLink>
              <NavLink to="/student/assessments" onClick={closeMenu}>Assessments</NavLink>
              <NavLink to="/student/placement-tracks" onClick={closeMenu}>Placement Tracks</NavLink>
              <NavLink to="/student/study-plan" onClick={closeMenu}>Study Planner</NavLink></>}
            {user?.role === 'admin' && <NavLink to="/admin/problems" onClick={closeMenu}>Manage problems</NavLink>}
            {user?.role === 'admin' && <NavLink to="/admin/judge/usage" onClick={closeMenu}>Judge Usage</NavLink>}
            {user?.role === 'admin' && <NavLink to="/admin/placement-tracks" onClick={closeMenu}>Placement Tracks</NavLink>}
            {user?.role === 'admin' && <NavLink to="/admin/institutions" onClick={closeMenu}>Institutions</NavLink>}
            <NavLink to="/roadmap" onClick={closeMenu}>Roadmap <ArrowUpRight size={14} aria-hidden="true" /></NavLink>
            {!isInitializing && !isSigningOut && <div className="account-nav">
              {user ? <>
                <span className="account-name" title={user.fullName}>{user.fullName}</span>
                <NavLink to={dashboardPath(user.role)} onClick={closeMenu}>Dashboard</NavLink>
                <button type="button" className="account-link" onClick={signOut}>Sign out</button>
              </> : <>
                <NavLink to="/login" onClick={closeMenu}>Sign in</NavLink>
                <NavLink to="/register" className="nav-cta" onClick={closeMenu}>Get started</NavLink>
              </>}
            </div>}
          </nav>
          <div className="header-status"><ApiStatus /></div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        {logoutFailed && <div className="page-container signout-notice">
          <p role="alert">The server could not end your session. Try signing out again.</p>
          <button type="button" className="account-link" onClick={signOut}>Retry sign out</button>
        </div>}
        <RouteBoundary><Outlet /></RouteBoundary>
      </main>
      <footer className="site-footer">
        <span><Code2 size={16} aria-hidden="true" /> CodeCampus</span>
        <p>Built for campus ambition. One step at a time.</p>
        <span className="footer-stage">Coding workspace release <span aria-hidden="true">↗</span></span>
      </footer>
    </div>
  );
}

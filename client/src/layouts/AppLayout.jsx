import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { ArrowUpRight, Code2, Menu, X } from 'lucide-react';
import { ApiStatus } from '../components/ApiStatus.jsx';

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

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
            <button className="future-nav" type="button" disabled>Practice <span>Soon</span></button>
            <button className="future-nav" type="button" disabled>Assessments <span>Soon</span></button>
            <NavLink to="/roadmap" onClick={closeMenu}>Roadmap <ArrowUpRight size={14} aria-hidden="true" /></NavLink>
          </nav>
          <div className="header-status"><ApiStatus /></div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}><Outlet /></main>
      <footer className="site-footer">
        <span><Code2 size={16} aria-hidden="true" /> CodeCampus</span>
        <p>Built for campus ambition. One step at a time.</p>
        <span className="footer-stage">Foundation release <span aria-hidden="true">↗</span></span>
      </footer>
    </div>
  );
}

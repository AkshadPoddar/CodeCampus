import { Link } from 'react-router-dom';

export function AuthCard({ title, description, children, footer, linkTo, linkLabel }) {
  return (
    <div className="page-container account-page">
      <section className="account-card" aria-labelledby="account-title">
        <h1 id="account-title">{title}</h1>
        <p className="page-description">{description}</p>
        {children}
        <p className="auth-footer">{footer} <Link to={linkTo}>{linkLabel}</Link></p>
      </section>
    </div>
  );
}

import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="page-container not-found">
      <div className="eyebrow">404 / A SMALL DETOUR</div>
      <h1>This page isn’t on the map.</h1>
      <p className="page-description">Head back to the overview to explore CodeCampus.</p>
      <Link to="/" className="button-primary">Back to CodeCampus</Link>
    </div>
  );
}

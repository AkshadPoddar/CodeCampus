import { Link, useParams } from 'react-router-dom';
import { PageHeading } from '../phase6/Phase6Ui.jsx';
import { DataState } from './Phase7Ui.jsx';
import { usePhase7Resource } from '../../hooks/usePhase7.js';

export function CoordinatorScopeGate({ children, institutionId: supplied }) {
  const { institutionId: param } = useParams();
  const institutionId = supplied ?? param;
  const institutions = usePhase7Resource('/coordinator/institutions?limit=25', { reconcile: true, interval: 15000 });
  return <DataState resource={institutions}>{({ items }) => items.some((item) => item.id === institutionId)
    ? children : <section className="page-container phase6-page p7-page"><PageHeading title="Institution unavailable" description="Check your current coordinator assignments." /><p className="auth-message auth-error" role="alert">This institution is unavailable to your account.</p>
      <Link className="problem-button" to="/coordinator/dashboard">Choose an institution</Link></section>}</DataState>;
}


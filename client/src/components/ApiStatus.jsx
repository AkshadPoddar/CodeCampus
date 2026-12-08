import { RefreshCw } from 'lucide-react';
import { useApiStatus } from '../hooks/useApiStatus.js';

const labels = { checking: 'Checking API', online: 'API online', offline: 'API unavailable' };

export function ApiStatus() {
  const { status, retry } = useApiStatus();

  return (
    <div className={`api-status ${status}`}>
      <span className="status-dot" aria-hidden="true" />
      <span role="status" aria-live="polite">{labels[status]}</span>
      {status === 'offline' && (
        <button type="button" onClick={retry} aria-label="Retry API connection" className="retry-button">
          <RefreshCw size={13} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';

export function useRetryDeadline(retryAt) {
  const [now, setNow] = useState(() => Date.now());
  const deadline = Date.parse(retryAt);
  useEffect(() => {
    if (!Number.isFinite(deadline)) return undefined;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, Math.min(2147483647, deadline - Date.now() + 10)));
    return () => clearTimeout(timer);
  }, [deadline]);
  return Number.isFinite(deadline) && deadline > now;
}

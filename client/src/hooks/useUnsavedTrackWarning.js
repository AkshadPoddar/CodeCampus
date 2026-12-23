import { useEffect } from 'react';

export function useUnsavedTrackWarning(dirty) {
  useEffect(() => {
    if (!dirty) return undefined;
    const unload = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', unload);
    return () => window.removeEventListener('beforeunload', unload);
  }, [dirty]);
}

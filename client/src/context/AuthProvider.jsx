import { useCallback, useEffect, useRef, useState } from 'react';
import { installAuthInterceptors } from '../services/api.js';
import { logIn, logOut, refreshSession, registerStudent } from '../services/authService.js';
import { AuthContext } from './authContext.js';
import { clearAssessmentDrafts } from '../utils/phase7.js';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const sessionRef = useRef(null);
  const generation = useRef(0);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [logoutFailed, setLogoutFailed] = useState(false);

  const storeSession = useCallback((nextSession, { preserveDrafts = false } = {}) => {
    if (!nextSession && !preserveDrafts) clearAssessmentDrafts();
    else if (nextSession && sessionRef.current?.user.id !== nextSession.user.id) clearAssessmentDrafts({ preserveUserId: nextSession.user.id });
    sessionRef.current = nextSession;
    setSession(nextSession);
  }, []);

  useEffect(() => {
    let active = true;
    async function refresh() {
      const startedAt = generation.current;
      try {
        const nextSession = await refreshSession();
        if (active && startedAt === generation.current) {
          const previousUser = sessionRef.current?.user;
          if (previousUser && previousUser.id !== nextSession.user.id) generation.current += 1;
          storeSession(nextSession);
        }
      } catch (error) {
        if (active && startedAt === generation.current) {
          const expired = [401, 403].includes(error.response?.status);
          const hadSession = Boolean(sessionRef.current);
          generation.current += 1;
          storeSession(null, { preserveDrafts: !expired });
          setAuthError(expired ? (hadSession ? 'Your session ended. Please sign in again.' : null)
            : 'The session could not be restored. Please sign in again.');
        }
        throw error;
      }
    }

    const ejectInterceptors = installAuthInterceptors({
      getAuth: () => ({ accessToken: sessionRef.current?.accessToken, generation: generation.current }),
      refresh,
    });
    void refresh().catch(() => {}).finally(() => { if (active) setIsInitializing(false); });
    return () => {
      active = false;
      ejectInterceptors();
    };
  }, [storeSession]);

  async function login(input) {
    const nextSession = await logIn(input);
    generation.current += 1;
    setAuthError(null);
    setLogoutFailed(false);
    storeSession(nextSession);
  }

  async function logout() {
    generation.current += 1;
    storeSession(null);
    setAuthError(null);
    setIsSigningOut(true);
    setLogoutFailed(false);
    try {
      await logOut();
    } catch {
      setLogoutFailed(true);
    } finally {
      setIsSigningOut(false);
    }
  }

  const updateUser = useCallback((user) => {
    const current = sessionRef.current;
    if (current?.user.id === user.id) storeSession({ ...current, user });
  }, [storeSession]);

  return (
    <AuthContext.Provider value={{
      user: session?.user, isInitializing, isSigningOut, authError, logoutFailed,
      login, logout, register: registerStudent, updateUser,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

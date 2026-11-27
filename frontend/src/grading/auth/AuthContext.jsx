import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as api from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // 'checking' until a stored token has been validated against the server
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState(api.session.token ? 'checking' : 'signedOut');

  useEffect(() => {
    api.onUnauthorized(() => {
      setUser(null);
      setStatus('signedOut');
    });
    if (!api.session.token) return;
    api.fetchMe()
      .then((me) => { setUser(me); setStatus('signedIn'); })
      .catch(() => { api.session.clear(); setStatus('signedOut'); });
  }, []);

  const startSession = useCallback(({ token, user: signedIn }) => {
    api.session.set(token);
    setUser(signedIn);
    setStatus('signedIn');
  }, []);

  const value = useMemo(() => ({
    user,
    status,
    signIn: async (email, password) => startSession(await api.signIn(email, password)),
    signUp: async (fields) => startSession(await api.signUp(fields)),
    signOut: async () => {
      try { await api.signOut(); } catch { /* the session is dropped locally either way */ }
      api.session.clear();
      setUser(null);
      setStatus('signedOut');
      window.location.hash = '#/grading';
    },
  }), [user, status, startSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

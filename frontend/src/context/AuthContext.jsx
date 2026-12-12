import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '../api/axios';
import { getCurrentUser, loginUser, registerUser } from '../api/researchApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(AUTH_TOKEN_KEY) || '');
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(AUTH_USER_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authLoading, setAuthLoading] = useState(Boolean(localStorage.getItem(AUTH_TOKEN_KEY)));

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(AUTH_TOKEN_KEY, nextToken);
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
    setToken('');
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    if (!token) {
      setAuthLoading(false);
      return undefined;
    }

    getCurrentUser()
      .then((me) => {
        if (!active) return;
        if (me) {
          setUser(me);
          localStorage.setItem(AUTH_USER_KEY, JSON.stringify(me));
        } else {
          logout();
        }
      })
      .catch(() => {
        if (active) logout();
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, logout]);

  const login = useCallback(
    async ({ email, password }) => {
      const result = await loginUser({ email, password });
      persistSession(result.token, result.user);
      return result.user;
    },
    [persistSession]
  );

  const register = useCallback(
    async ({ name, email, password }) => {
      const result = await registerUser({ name, email, password });
      persistSession(result.token, result.user);
      return result.user;
    },
    [persistSession]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        authLoading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
};


import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api';

const DEVICE_ID_KEY = 'mona_device_id';
const AUTH_TOKEN_KEY = 'pos_token';
const AUTH_USER_KEY = 'pos_user';

function getStoredAuthValue(key) {
  return localStorage.getItem(key) || sessionStorage.getItem(key);
}

function clearStoredAuth() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  sessionStorage.removeItem(AUTH_TOKEN_KEY);
  sessionStorage.removeItem(AUTH_USER_KEY);
}

function getDeviceIdentity() {
  let deviceId = localStorage.getItem(DEVICE_ID_KEY);
  if (!deviceId) {
    deviceId = window.crypto?.randomUUID?.() || `mona-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  }

  return {
    deviceId,
    deviceName: `POS ${navigator.platform || 'Browser'} device`,
  };
}

// Keep consumers from crashing during hot reloads or when a standalone page
// is rendered outside the provider. The real provider replaces this value.
const AuthContext = createContext({
  user: null,
  token: null,
  loading: true,
  login: async () => {},
  logout: () => {},
  isAdmin: false,
  isSuperAdmin: false,
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = getStoredAuthValue(AUTH_USER_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => getStoredAuthValue(AUTH_TOKEN_KEY));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function verifyUser() {
      if (!token) {
        setLoading(false);
        return;
      }

      // Render the cached session immediately. The backend still verifies the
      // token in the background and protects every API request.
      if (user) setLoading(false);

      try {
        const res = await api.getMe();
        setUser(res.data.user);
        const userData = JSON.stringify(res.data.user);
        if (localStorage.getItem(AUTH_TOKEN_KEY)) {
          localStorage.setItem(AUTH_USER_KEY, userData);
        } else {
          sessionStorage.setItem(AUTH_USER_KEY, userData);
        }
      } catch {
        logout();
      } finally {
        setLoading(false);
      }
    }

    verifyUser();

    const handleAuthChange = () => {
      setToken(null);
      setUser(null);
    };
    window.addEventListener('auth_change', handleAuthChange);
    return () => window.removeEventListener('auth_change', handleAuthChange);
  }, [token]);

  const login = async (username, password, rememberMe = false) => {
    const res = await api.login({ username, password, ...getDeviceIdentity() });
    const { token: receivedToken, user: receivedUser } = res.data;
    setToken(receivedToken);
    setUser(receivedUser);
    clearStoredAuth();
    const storage = rememberMe ? localStorage : sessionStorage;
    storage.setItem(AUTH_TOKEN_KEY, receivedToken);
    storage.setItem(AUTH_USER_KEY, JSON.stringify(receivedUser));
    return receivedUser;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    clearStoredAuth();
  };

  const isSuperAdmin = user?.role === 'SUPERADMIN';
  const isAdmin = user?.role === 'ADMIN' || isSuperAdmin;

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout, isAdmin, isSuperAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

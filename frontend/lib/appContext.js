'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';

const AppContext = createContext(null);

const ROLE_STORAGE_KEY = 'patientos_dev_role';

export function AppProvider({ children }) {
  const [role, setRoleState] = useState('doctor');
  const [toastMessage, setToastMessage] = useState(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(ROLE_STORAGE_KEY);
      if (saved === 'doctor' || saved === 'patient') {
        setRoleState(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const setRole = useCallback(
    (nextRole) => {
      const normalized = nextRole === 'patient' ? 'patient' : 'doctor';
      setRoleState(normalized);
      try {
        window.localStorage.setItem(ROLE_STORAGE_KEY, normalized);
      } catch {
        // ignore storage errors
      }
      showToast(`Dev role switched to ${normalized === 'patient' ? 'Patient' : 'Doctor'} view.`);
    },
    [showToast]
  );

  return (
    <AppContext.Provider
      value={{
        role,
        setRole,
        toastMessage,
        showToast,
        clearToast: () => setToastMessage(null),
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}

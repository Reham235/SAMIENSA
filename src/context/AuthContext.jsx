import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userRole, setUserRole] = useState(null); // 'admin' or 'cashier'
  const [isFirstRun, setIsFirstRun] = useState(false);
  const [isActivated, setIsActivated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [protectedPages, setProtectedPages] = useState([]);
  const [sessionUnlocked, setSessionUnlocked] = useState(false);

  const checkAuth = useCallback(async () => {
    try {
      setAuthLoading(true);
      // Check activation flag first
      const activationResult = await window.electronAPI.auth.checkActivation();
      if (!activationResult.isActivated) {
        setIsActivated(false);
        setIsAuthenticated(false);
        return;
      }
      setIsActivated(true);
      // Check if admin password has been set
      const authResult = await window.electronAPI.auth.check();
      if (!authResult.hasPassword) {
        setIsFirstRun(true);
        setIsAuthenticated(false);
        return;
      }
      setIsFirstRun(false);
      setIsAuthenticated(false);
      // Load protected pages
      const pagesResult = await window.electronAPI.auth.getProtectedPages();
      if (pagesResult.success) {
        setProtectedPages(pagesResult.data || []);
      }
    } catch (error) {
      console.error('Auth check error:', error);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const activateWithDevPassword = async (password) => {
    const result = await window.electronAPI.auth.verifyDevPassword(password);
    if (result.success) {
      await window.electronAPI.auth.writeActivation();
      await checkAuth();
    }
    return result;
  };

  const setupPassword = async (password) => {
    const result = await window.electronAPI.auth.setup(password);
    if (result.success) {
      setIsFirstRun(false);
      setIsAuthenticated(true);
      setUserRole('admin');
    }
    return result;
  };

  const login = async (password) => {
    const result = await window.electronAPI.auth.login(password);
    if (result.success) {
      setIsAuthenticated(true);
      setUserRole(result.role);
      
      // If admin logs in, fully unlock the session so all protected pages are viewable
      if (result.role === 'admin') {
        setSessionUnlocked(true);
      }
    }
    return result;
  };

  const logout = () => {
    setIsAuthenticated(false);
    setUserRole(null);
    setSessionUnlocked(false);
  };

  const lockSession = () => setSessionUnlocked(false);
  const unlockSession = () => setSessionUnlocked(true);

  const refreshProtectedPages = async () => {
    const pagesResult = await window.electronAPI.auth.getProtectedPages();
    if (pagesResult.success) {
      setProtectedPages(pagesResult.data || []);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        userRole,
        isFirstRun,
        isActivated,
        authLoading,
        protectedPages,
        sessionUnlocked,
        lockSession,
        unlockSession,
        login,
        setupPassword,
        activateWithDevPassword,
        logout,
        refreshProtectedPages,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

export default AuthContext;

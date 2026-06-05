import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { fleetApi, tokenKey } from "../services/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(tokenKey)));

  useEffect(() => {
    const token = localStorage.getItem(tokenKey);

    if (!token) {
      setLoading(false);
      return;
    }

    fleetApi
      .me()
      .then(setUser)
      .catch(() => localStorage.removeItem(tokenKey))
      .finally(() => setLoading(false));
  }, []);

  async function acceptAuth(action, payload) {
    const result = await action(payload);
    localStorage.setItem(tokenKey, result.token);
    setUser(result.user);
    return result.user;
  }

  const value = useMemo(
    () => ({
      user,
      loading,
      login: (payload) => acceptAuth(fleetApi.login, payload),
      register: (payload) => acceptAuth(fleetApi.register, payload),
      logout: () => {
        localStorage.removeItem(tokenKey);
        setUser(null);
      },
      canWrite: ["OWNER", "ADMIN", "MANAGER", "DISPATCHER"].includes(user?.role),
      canAdmin: ["OWNER", "ADMIN"].includes(user?.role)
    }),
    [user, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}


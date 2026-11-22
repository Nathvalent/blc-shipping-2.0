import { createContext, useEffect, useState } from "react";
import { api } from "../axios/axios";

export const AppContext = createContext();

export default function AppProvider({ children }) {
  const [token, setToken] = useState(sessionStorage.getItem("token"));
  const [user, setUser] = useState(null);
  // FIX BUG #1: track whether the initial auth check is still running.
  // While true, protected routes show a loading screen instead of <Login />.
  const [isLoadingAuth, setIsLoadingAuth] = useState(!!sessionStorage.getItem("token"));

  async function getUser() {
    try {
      const res = await api.get("user", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      setUser(res.data);
    } catch (error) {
      console.error("Error fetching user:", error);
      // Token is invalid/expired (or the check failed) -> clear it so the
      // user is sent to the Login form instead of waiting forever.
      setUser(null);
      setToken(null);
    }
  }

  useEffect(() => {
    if (token) {
      setIsLoadingAuth(true);
      getUser().finally(() => setIsLoadingAuth(false));
    } else {
      setUser(null);
      setIsLoadingAuth(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (token) {
      sessionStorage.setItem("token", token);
    } else {
      sessionStorage.removeItem("token");
    }
  }, [token]);

  return (
    <AppContext.Provider
      value={{
        token,
        setToken,
        user,
        setUser,
        isLoadingAuth,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

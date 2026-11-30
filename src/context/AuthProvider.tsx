import { useEffect, useState, type ReactNode } from "react";
import {
  NotSignedInError,
  getCustomer,
  getEndpoints,
  hasSession,
  logout,
  startLogin,
  type Customer,
} from "@/lib/customerAccount";
import { AuthContext, type AuthContextValue, type AuthStatus } from "./auth";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(() =>
    hasSession() ? "loading" : "signedOut"
  );
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [accountUrl, setAccountUrl] = useState<string | null>(null);
  // Bumped by reload() to re-run the session check.
  const [loadCount, setLoadCount] = useState(0);

  useEffect(() => {
    if (!hasSession()) return;
    let cancelled = false;
    Promise.all([getCustomer(), getEndpoints()])
      .then(([loadedCustomer, endpoints]) => {
        if (cancelled) return;
        setCustomer(loadedCustomer);
        setAccountUrl(endpoints.accountPage);
        setStatus("signedIn");
      })
      .catch((error) => {
        if (cancelled) return;
        // NotSignedInError means the session expired; anything else is
        // unexpected (e.g. offline) and the session is kept for a retry.
        if (!(error instanceof NotSignedInError)) {
          console.error("Failed to load customer:", error);
        }
        setCustomer(null);
        setAccountUrl(null);
        setStatus("signedOut");
      });
    return () => {
      cancelled = true;
    };
  }, [loadCount]);

  const value: AuthContextValue = {
    status,
    customer,
    accountUrl,
    signIn: () =>
      startLogin(window.location.pathname + window.location.search),
    signOut: logout,
    reload: () => {
      setStatus(hasSession() ? "loading" : "signedOut");
      setLoadCount((count) => count + 1);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

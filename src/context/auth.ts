import { createContext, useContext } from "react";
import type { Customer } from "@/lib/customerAccount";

export type AuthStatus = "loading" | "signedOut" | "signedIn";

export type AuthContextValue = {
  status: AuthStatus;
  /** The signed-in customer's name and email; null unless signed in. */
  customer: Customer | null;
  /** Shopify's hosted account page (orders, addresses); null unless signed in. */
  accountUrl: string | null;
  /** Sends the shopper to Shopify's sign-in page, returning here afterwards. */
  signIn: () => Promise<void>;
  /** Signs out locally and on Shopify, then returns to the home page. */
  signOut: () => Promise<void>;
  /** Re-reads the session (used after the sign-in callback stores tokens). */
  reload: () => void;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return value;
}

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "@/context/auth";
import { completeLogin } from "@/lib/customerAccount";
import { Button } from "./ui/button";

/** Shopify redirects here after sign-in; finishes it and returns the shopper. */
export default function AccountCallback() {
  const { reload, signIn } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  // The authorization code is single-use; StrictMode runs effects twice in
  // development, so make sure only the first run trades it for tokens.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    completeLogin(new URLSearchParams(window.location.search))
      .then((returnTo) => {
        reload();
        navigate(returnTo || "/", { replace: true });
      })
      .catch((err: unknown) => {
        // Token/OAuth errors aren't written for shoppers; keep the detail in
        // the console.
        console.error("Sign-in failed:", err);
        setError("Something went wrong signing in. Please try again.");
      });
  }, [navigate, reload]);

  return (
    <div className="inset-white-background flex-col items-center justify-center gap-4">
      {error ? (
        <>
          <p className="body-text">We couldn't sign you in.</p>
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
          <Button onClick={() => signIn()}>Try again</Button>
        </>
      ) : (
        <p className="body-text">Signing you in…</p>
      )}
    </div>
  );
}

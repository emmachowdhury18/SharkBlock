/**
 * Shopify Customer Account API sign-in for a browser-only app (OAuth 2.0
 * authorization code flow with PKCE, "public" client — no secret).
 *
 * Shoppers sign in on Shopify's hosted page; new emails become accounts
 * automatically. Shopify only redirects back to registered HTTPS callback
 * URLs (never localhost) — see "Customer accounts" in CLAUDE.md.
 */

const STORE_DOMAIN = import.meta.env.VITE_SHOPIFY_STORE_DOMAIN;
const CLIENT_ID = import.meta.env.VITE_SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID;

const SCOPE = "openid email customer-account-api:full";
/** Tokens, kept across reloads and tabs. */
const SESSION_KEY = "customerSession";
/** PKCE verifier, state and nonce for a sign-in in progress (this tab only). */
const LOGIN_STATE_KEY = "customerLoginState";
/** Refresh this long before the access token actually expires. */
const EXPIRY_MARGIN_MS = 60_000;

export const CALLBACK_PATH = "/account/callback";

export class NotSignedInError extends Error {
  constructor() {
    super("Not signed in");
    this.name = "NotSignedInError";
  }
}

// ---------------------------------------------------------------------------
// Endpoint discovery
// ---------------------------------------------------------------------------

type Endpoints = {
  authorization: string;
  token: string;
  endSession: string;
  graphql: string;
  /** Shopify's hosted account page (orders, addresses, profile). */
  accountPage: string;
};

let endpointsPromise: Promise<Endpoints> | null = null;

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
}

/** Looks up Shopify's auth and API URLs once per page load. */
export function getEndpoints(): Promise<Endpoints> {
  endpointsPromise ??= (async () => {
    const [oidc, api] = await Promise.all([
      fetchJson<{
        authorization_endpoint: string;
        token_endpoint: string;
        end_session_endpoint: string;
      }>(`https://${STORE_DOMAIN}/.well-known/openid-configuration`),
      fetchJson<{ graphql_api: string }>(
        `https://${STORE_DOMAIN}/.well-known/customer-account-api`
      ),
    ]);
    return {
      authorization: oidc.authorization_endpoint,
      token: oidc.token_endpoint,
      endSession: oidc.end_session_endpoint,
      graphql: api.graphql_api,
      // graphql_api is ".../{shopId}/account/customer/api/{version}/graphql";
      // the account page is the ".../{shopId}/account" part.
      accountPage: api.graphql_api.replace(/\/customer\/api\/.*$/, ""),
    };
  })().catch((error) => {
    endpointsPromise = null; // Allow a retry after a network failure.
    throw error;
  });
  return endpointsPromise;
}

// ---------------------------------------------------------------------------
// PKCE helpers
// ---------------------------------------------------------------------------

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function randomString(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier)
  );
  return base64Url(new Uint8Array(digest));
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const payload = jwt.split(".")[1] ?? "";
  const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(base64));
}

function redirectUri(): string {
  return `${window.location.origin}${CALLBACK_PATH}`;
}

// ---------------------------------------------------------------------------
// Session storage
// ---------------------------------------------------------------------------

type Session = {
  accessToken: string;
  refreshToken: string | null;
  idToken: string | null;
  /** Epoch ms when the access token expires. */
  expiresAt: number;
};

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  expires_in: number;
};

function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function saveSession(tokens: TokenResponse, previous?: Session | null) {
  const session: Session = {
    accessToken: tokens.access_token,
    // Keep the old refresh/id token if Shopify doesn't send new ones.
    refreshToken: tokens.refresh_token ?? previous?.refreshToken ?? null,
    idToken: tokens.id_token ?? previous?.idToken ?? null,
    expiresAt: Date.now() + tokens.expires_in * 1000,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export function hasSession(): boolean {
  return loadSession() !== null;
}

// ---------------------------------------------------------------------------
// Sign in / out
// ---------------------------------------------------------------------------

type LoginState = {
  verifier: string;
  state: string;
  nonce: string;
  returnTo: string;
};

/** Sends the shopper to Shopify's sign-in page. */
export async function startLogin(returnTo: string): Promise<void> {
  // Checked here rather than at import so a missing ID only breaks sign-in,
  // not the whole site.
  if (!CLIENT_ID) {
    throw new Error("Missing VITE_SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID env var");
  }
  const { authorization } = await getEndpoints();
  const login: LoginState = {
    verifier: randomString(),
    state: randomString(),
    nonce: randomString(),
    returnTo,
  };
  sessionStorage.setItem(LOGIN_STATE_KEY, JSON.stringify(login));

  const url = new URL(authorization);
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: "code",
    redirect_uri: redirectUri(),
    scope: SCOPE,
    state: login.state,
    nonce: login.nonce,
    code_challenge: await codeChallenge(login.verifier),
    code_challenge_method: "S256",
  }).toString();
  window.location.assign(url.toString());
}

/**
 * Finishes sign-in on the callback page: checks the response matches the
 * sign-in this tab started, trades the code for tokens and stores them.
 * Returns the path the shopper started from.
 */
export async function completeLogin(params: URLSearchParams): Promise<string> {
  const raw = sessionStorage.getItem(LOGIN_STATE_KEY);
  sessionStorage.removeItem(LOGIN_STATE_KEY);

  const error = params.get("error");
  if (error) {
    throw new Error(params.get("error_description") ?? error);
  }
  if (!raw) {
    throw new Error("No sign-in was started in this tab.");
  }
  const login = JSON.parse(raw) as LoginState;
  const code = params.get("code");
  if (!code || params.get("state") !== login.state) {
    throw new Error("The sign-in response didn't match. Please try again.");
  }

  const { token } = await getEndpoints();
  const res = await fetch(token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CLIENT_ID,
      redirect_uri: redirectUri(),
      code,
      code_verifier: login.verifier,
    }),
  });
  if (!res.ok) {
    throw new Error(`Sign-in failed (${res.status}): ${await res.text()}`);
  }
  const tokens = (await res.json()) as TokenResponse;

  if (tokens.id_token && decodeJwtPayload(tokens.id_token).nonce !== login.nonce) {
    throw new Error("The sign-in response didn't match. Please try again.");
  }

  saveSession(tokens);
  return login.returnTo;
}

/** Clears local tokens and ends the Shopify session, returning to the home page. */
export async function logout(): Promise<void> {
  const session = loadSession();
  clearSession();
  if (!session?.idToken) {
    window.location.assign("/");
    return;
  }
  const { endSession } = await getEndpoints();
  const url = new URL(endSession);
  url.search = new URLSearchParams({
    id_token_hint: session.idToken,
    post_logout_redirect_uri: `${window.location.origin}/`,
  }).toString();
  window.location.assign(url.toString());
}

// ---------------------------------------------------------------------------
// Tokens and API calls
// ---------------------------------------------------------------------------

let refreshPromise: Promise<string | null> | null = null;

async function refresh(session: Session): Promise<string | null> {
  if (!session.refreshToken) {
    clearSession();
    return null;
  }
  const { token } = await getEndpoints();
  const res = await fetch(token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: CLIENT_ID,
      refresh_token: session.refreshToken,
    }),
  });
  if (res.status >= 400 && res.status < 500) {
    // Refresh token expired or revoked: the shopper must sign in again.
    clearSession();
    return null;
  }
  if (!res.ok) throw new Error(`Token refresh failed (${res.status})`);
  const tokens = (await res.json()) as TokenResponse;
  saveSession(tokens, session);
  return tokens.access_token;
}

/** A current access token, refreshed if needed, or null when signed out. */
export async function getAccessToken(): Promise<string | null> {
  const session = loadSession();
  if (!session) return null;
  if (session.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
    return session.accessToken;
  }
  // Share one refresh between concurrent callers.
  refreshPromise ??= refresh(session).finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

async function customerFetch<T>(
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const accessToken = await getAccessToken();
  if (!accessToken) throw new NotSignedInError();
  const { graphql } = await getEndpoints();
  const res = await fetch(graphql, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // Customer Account API takes the raw token, without "Bearer".
      Authorization: accessToken,
    },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status === 401) {
    clearSession();
    throw new NotSignedInError();
  }
  const { data, errors } = await res.json();
  if (errors?.length) {
    throw new Error(errors.map((e: { message: string }) => e.message).join(", "));
  }
  return data as T;
}

export type Customer = {
  firstName: string | null;
  email: string | null;
};

const CUSTOMER_QUERY = /* GraphQL */ `
  query Customer {
    customer {
      firstName
      emailAddress {
        emailAddress
      }
    }
  }
`;

export async function getCustomer(): Promise<Customer> {
  const data = await customerFetch<{
    customer: {
      firstName: string | null;
      emailAddress: { emailAddress: string } | null;
    };
  }>(CUSTOMER_QUERY);
  return {
    firstName: data.customer.firstName,
    email: data.customer.emailAddress?.emailAddress ?? null,
  };
}

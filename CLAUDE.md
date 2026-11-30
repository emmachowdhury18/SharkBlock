# CLAUDE.md

Sharkblock is a small marketing + storefront site: a React 19 single-page app built with Vite, styled with Tailwind v4 and shadcn/ui components, selling products through the Shopify Storefront API.

## Commands

- `npm run dev` — start the Vite dev server
- `npm run build` — type-check (`tsc -b`) then build to `dist/`
- `npm run lint` — ESLint over the repo
- `npm run preview` — serve the production build

There is no test suite. Verify changes with `npm run build` and `npm run lint`, and check UI changes in the browser.

## Environment

`.env` (gitignored) must define:

- `VITE_SHOPIFY_STORE_DOMAIN`
- `VITE_SHOPIFY_STOREFRONT_TOKEN`
- `VITE_SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID` (Customer Account API client ID, from the Headless channel)

`src/lib/shopify.ts` throws at import time if either Storefront variable is missing, so the whole app fails to load without them. A missing client ID only breaks sign-in. Never commit `.env` or print its values.

## Architecture

- **Routing** — `src/main.tsx` defines routes with `createBrowserRouter` from `react-router` (v7, import from `"react-router"`, not `react-router-dom`). All pages render inside `Layout` via `<Outlet />`.
- **Layout** — `src/layout.tsx` (lowercase filename) wraps Header, the page `<Outlet />` and Footer in `AuthProvider` > `CartProvider` (auth is outside so the cart can link to the customer).
- **Cart** — `src/context/CartProvider.tsx` owns cart state; read it anywhere with `useCart()` from `@/context/cart` (hook and types are in a separate file so fast refresh works). The cart ID persists in localStorage via `useLocalStorage("cartId")` and the cart is refetched on load. Quantity changes are optimistic: `setQuantity(variantId, n)` updates `getQuantity` instantly, then a per-variant ~400ms debounce sends one Shopify request through a serial queue (add / create cart / update / remove at 0). On failure or a reduced quantity the display falls back to Shopify's cart and `getError(variantId)` returns the message. `isSyncing` is true while changes are unconfirmed — checkout is disabled then. `QuantityControl` (`src/components/QuantityControl.tsx`) is the shared −/qty/+ UI used on the Shop page and in the cart drawer. When signed in, the cart is linked to the customer (`cartBuyerIdentityUpdate` with the Customer Account access token) whenever the cart ID changes, and again in `prepareCheckout()` — Shopify requires re-linking after each token refresh — so the drawer's Checkout button calls `prepareCheckout()` rather than linking straight to `checkoutUrl`. `resetCart()` runs on sign-out.
- **Customer accounts** — Shopify's new customer accounts via the Customer Account API, as an OAuth 2.0 + PKCE *public* client (no secret). `src/lib/customerAccount.ts` does endpoint discovery (`/.well-known/openid-configuration` and `/.well-known/customer-account-api` on the store domain), `startLogin` → Shopify's hosted sign-in (emailed code; new emails become accounts), `completeLogin` on `/account/callback` (`src/components/AccountCallback.tsx`), token refresh, `logout`, and Customer Account GraphQL calls (raw token in `Authorization`, no "Bearer"). Tokens live in localStorage (`customerSession`); the in-progress PKCE state lives in sessionStorage. `AuthProvider` / `useAuth()` (`@/context/auth`) expose `status`, `customer`, `accountUrl`, `signIn`, `signOut`. `UserMenu` is the header icon: sign-in when signed out, a dropdown (name, My account, Sign out) when signed in.
- **Pages** — `src/components/` holds page components (`Home`, `About`, `CustomerTestimonials`, `Shop`) plus `Header` and `Footer`. Nav links live in `src/constants/links.ts` and are shared by Header and Footer — add new pages there and in the router.
- **Shopify** — `src/lib/shopify.ts` is the only place that talks to Shopify. It wraps GraphQL calls in `shopifyFetch` and exports typed helpers (`getProduct`, `getCart`, and the cart mutations `createCart`, `addToCart`, `updateCartLine`, `removeCartLine`, `updateCartBuyerIdentity`, which return `{ cart, errorMessage }` because Shopify can return a cart and user errors together). Add new queries/mutations here with matching TypeScript types, reusing `CART_FRAGMENT` for anything that returns a cart. Checkout is handled by redirecting to the cart's `checkoutUrl`.

## Customer accounts setup

Configured in Shopify admin → Headless channel → the storefront → Customer Account API (client type **Public**). Every URL must be HTTPS with a full domain; Shopify rejects `localhost` and `http`:

- **Callback URIs:** `https://sharkblockrepellent.com/account/callback`, plus the dev tunnel's `https://<ngrok-domain>/account/callback`
- **JavaScript origins:** `https://sharkblockrepellent.com`, plus the tunnel origin
- **Logout URIs:** `https://sharkblockrepellent.com/`, plus the tunnel origin with `/`

Add `www.` variants too if the site is served there. The hosting must serve `index.html` for `/account/callback` (SPA fallback), like the other routes.

**Testing sign-in locally:** run `npm run dev`, then `ngrok http 5173 --url https://aroma-reptilian-renewed.ngrok-free.dev` (the fixed dev tunnel domain registered in Shopify), and open the site through that URL. `vite.config.ts` allows only that host in `server.allowedHosts`; update it if the tunnel domain changes.

## Styling and UI components

- Tailwind v4 via `@tailwindcss/vite` (no `tailwind.config` file). Theme tokens (shadcn CSS variables, brand primary `#0b333a`) are in `src/index.css`; site-wide layout styles (ocean background, `.background`, `.main-content`, nav link classes) are in `src/globals.css`, imported by `layout.tsx`.
- Fonts: Bebas Neue (headings) and Lato (body) via `@fontsource`.
- shadcn/ui (`components.json`, style `base-vega`) built on `@base-ui/react`, not Radix. Generated components live in `src/components/ui/`. Icons come from `lucide-react`.
- `cn` (class joining + Tailwind conflict merging) comes from the npm package `cn`, a drop-in replacement for `clsx` + `tailwind-merge`. `src/lib/utils.ts` re-exports it so components generated by the shadcn CLI (which import from `@/lib/utils`, per `components.json`) build unchanged. Keep that file as a plain re-export; don't add `clsx` or `tailwind-merge`.

## Conventions

- Use the `@/` alias for imports from `src/` (configured in `vite.config.ts` and the tsconfigs).
- TypeScript with `verbatimModuleSyntax`: import types with `import { type X }` / `import type`.
- `noUnusedLocals` and `noUnusedParameters` are on — the build fails on unused code.
- Function components with default exports for pages; prefer Tailwind classes over adding new global CSS.

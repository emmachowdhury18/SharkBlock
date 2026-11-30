import { useEffect, useRef, useState, type ReactNode } from "react";
import useLocalStorage from "@/hooks/useLocalStorage";
import { getAccessToken } from "@/lib/customerAccount";
import {
  addToCart,
  createCart,
  getCart,
  removeCartLine,
  updateCartBuyerIdentity,
  updateCartLine,
  type CartMutationResult,
  type ShopifyCart,
} from "@/lib/shopify";
import { useAuth } from "./auth";
import { CartContext, type CartContextValue } from "./cart";

/** How long to wait after the last click before syncing to Shopify. */
const SYNC_DELAY_MS = 400;

type QuantityMap = Record<string, number>;
type ErrorMap = Record<string, string>;

function findLine(cart: ShopifyCart | null, variantId: string) {
  return cart?.lines.nodes.find((line) => line.merchandise.id === variantId);
}

const CART_ID_KEY = "cartId";

export function CartProvider({ children }: { children: ReactNode }) {
  const { status: authStatus } = useAuth();
  const [cartId, setCartId] = useLocalStorage(CART_ID_KEY, null);
  const [cart, setCart] = useState<ShopifyCart | null>(null);
  // Quantities the shopper has chosen that Shopify hasn't confirmed yet.
  const [pending, setPending] = useState<QuantityMap>({});
  const [errors, setErrors] = useState<ErrorMap>({});

  // Refs give queued sync tasks the latest values without waiting for a render.
  const cartRef = useRef<ShopifyCart | null>(null);
  const cartIdRef = useRef<string | null>(cartId);
  const pendingRef = useRef<QuantityMap>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // Syncs run one at a time so responses can't arrive out of order and
  // two quick first clicks can't create two carts.
  const queue = useRef<Promise<void>>(Promise.resolve());
  // The cart and customer token last linked, so we only re-link on a change.
  const linked = useRef<{ cartId: string; token: string } | null>(null);

  function enqueue(task: () => Promise<void>): Promise<void> {
    queue.current = queue.current.then(task);
    return queue.current;
  }

  function applyCart(next: ShopifyCart | null) {
    cartRef.current = next;
    setCart(next);
    if (next && next.id !== cartIdRef.current) {
      cartIdRef.current = next.id;
      setCartId(next.id);
    }
  }

  function updatePending(update: (current: QuantityMap) => QuantityMap) {
    pendingRef.current = update(pendingRef.current);
    setPending(pendingRef.current);
  }

  function setError(variantId: string, message: string | null) {
    setErrors((current) => {
      if (message === null) {
        if (!(variantId in current)) return current;
        const next = { ...current };
        delete next[variantId];
        return next;
      }
      return { ...current, [variantId]: message };
    });
  }

  useEffect(() => {
    if (!cartId) return;
    getCart(cartId).then((fetchedCart) => {
      if (fetchedCart) {
        cartRef.current = fetchedCart;
        setCart(fetchedCart);
      } else {
        // Cart expired or was deleted on Shopify's side.
        cartRef.current = null;
        cartIdRef.current = null;
        setCart(null);
        setCartId(null);
      }
    });
    // Only load once on mount; later cart IDs come from our own mutations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const pendingTimers = timers.current;
    return () => pendingTimers.forEach(clearTimeout);
  }, []);

  async function syncVariant(variantId: string) {
    const desired = pendingRef.current[variantId];
    if (desired === undefined) return;

    const line = findLine(cartRef.current, variantId);
    const currentId = cartIdRef.current;
    let message: string | null;

    try {
      let result: CartMutationResult | null = null;
      if (desired === (line?.quantity ?? 0)) {
        result = null; // Clicks cancelled out; nothing to send.
      } else if (!line) {
        result = currentId
          ? await addToCart(currentId, variantId, desired)
          : await createCart(variantId, desired);
      } else if (desired === 0) {
        result = await removeCartLine(currentId!, line.id);
      } else {
        result = await updateCartLine(currentId!, line.id, desired);
      }

      if (result) applyCart(result.cart);
      message = result?.errorMessage ?? null;

      const confirmed = findLine(cartRef.current, variantId)?.quantity ?? 0;
      if (!message && confirmed !== desired) {
        message =
          confirmed < desired && confirmed > 0
            ? `Only ${confirmed} available.`
            : "Couldn't update the quantity. Please try again.";
      }
    } catch (error) {
      // Network or GraphQL errors aren't written for shoppers; log the detail
      // and show a friendly message. (Shopify's userErrors, which are
      // shopper-facing, arrive via result.errorMessage above instead.)
      console.error("Failed to update cart:", error);
      message = "Couldn't update your cart. Please try again.";
    }

    // Keep the pending value if the shopper clicked again while this request
    // was in flight; the next sync will send it. Otherwise fall back to
    // whatever Shopify confirmed (which also rolls back failed changes).
    if (pendingRef.current[variantId] === desired) {
      updatePending((current) => {
        const next = { ...current };
        delete next[variantId];
        return next;
      });
      setError(variantId, message);
    }
  }

  function scheduleSync(variantId: string) {
    clearTimeout(timers.current.get(variantId));
    timers.current.set(
      variantId,
      setTimeout(() => {
        timers.current.delete(variantId);
        enqueue(() => syncVariant(variantId));
      }, SYNC_DELAY_MS)
    );
  }

  /**
   * Attaches the signed-in customer to the cart so checkout pre-fills their
   * details. Runs in the sync queue. Shopify's docs say to re-link whenever
   * the access token is refreshed, so this re-links if the token changed.
   */
  async function linkCustomer() {
    const current = cartRef.current;
    if (!current) return;
    try {
      const token = await getAccessToken();
      if (!token) return;
      if (
        linked.current?.cartId === current.id &&
        linked.current.token === token
      ) {
        return;
      }
      const result = await updateCartBuyerIdentity(current.id, token);
      applyCart(result.cart);
      if (result.errorMessage) {
        console.warn("Couldn't link cart to customer:", result.errorMessage);
      } else {
        linked.current = { cartId: current.id, token };
      }
    } catch (error) {
      // Not fatal: checkout still works, just without pre-filled details.
      console.error("Couldn't link cart to customer:", error);
    }
  }

  const currentCartId = cart?.id;
  useEffect(() => {
    if (authStatus !== "signedIn" || !currentCartId) return;
    enqueue(linkCustomer);
    // enqueue/linkCustomer read refs, so they don't need to be dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authStatus, currentCartId]);

  /**
   * Waits for queued cart changes and, when signed in, refreshes the
   * customer link, then returns the URL to send the shopper to checkout.
   */
  async function prepareCheckout(): Promise<string | null> {
    await (authStatus === "signedIn" ? enqueue(linkCustomer) : queue.current);
    return cartRef.current?.checkoutUrl ?? null;
  }

  /** Forgets the cart (used on sign-out so the next shopper starts fresh). */
  function resetCart() {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    window.localStorage.removeItem(CART_ID_KEY);
    cartRef.current = null;
    cartIdRef.current = null;
    pendingRef.current = {};
    linked.current = null;
    setCart(null);
    setCartId(null);
    setPending({});
    setErrors({});
  }

  function getQuantity(variantId: string) {
    return pending[variantId] ?? findLine(cart, variantId)?.quantity ?? 0;
  }

  function setQuantity(variantId: string, quantity: number) {
    const next = Math.max(0, Math.floor(quantity));
    updatePending((current) => ({ ...current, [variantId]: next }));
    setError(variantId, null);
    scheduleSync(variantId);
  }

  const quantities = new Map<string, number>();
  cart?.lines.nodes.forEach((line) =>
    quantities.set(line.merchandise.id, line.quantity)
  );
  Object.entries(pending).forEach(([id, qty]) => quantities.set(id, qty));
  const totalQuantity = [...quantities.values()].reduce((a, b) => a + b, 0);

  const value: CartContextValue = {
    cart,
    totalQuantity,
    isSyncing: Object.keys(pending).length > 0,
    getQuantity,
    setQuantity,
    getError: (variantId) => errors[variantId] ?? null,
    prepareCheckout,
    resetCart,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

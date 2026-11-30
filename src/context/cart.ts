import { createContext, useContext } from "react";
import type { ShopifyCart } from "@/lib/shopify";

export type CartContextValue = {
  /** The cart as last confirmed by Shopify. */
  cart: ShopifyCart | null;
  /** Item count including clicks not yet synced to Shopify. */
  totalQuantity: number;
  /** True while any quantity change is waiting to be confirmed by Shopify. */
  isSyncing: boolean;
  /** Quantity to display for a variant, including unsynced changes. */
  getQuantity: (variantId: string) => number;
  /** Set a variant's quantity. Updates instantly; syncs to Shopify shortly after. 0 removes it. */
  setQuantity: (variantId: string, quantity: number) => void;
  /** The last sync error for a variant, if any. */
  getError: (variantId: string) => string | null;
  /** Finishes pending cart work (and customer linking); returns the checkout URL. */
  prepareCheckout: () => Promise<string | null>;
  /** Forgets the current cart, e.g. on sign-out. */
  resetCart: () => void;
};

export const CartContext = createContext<CartContextValue | null>(null);

export function useCart(): CartContextValue {
  const value = useContext(CartContext);
  if (!value) {
    throw new Error("useCart must be used inside <CartProvider>");
  }
  return value;
}

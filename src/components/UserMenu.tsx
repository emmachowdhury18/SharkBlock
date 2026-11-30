import { CircleUser } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/context/auth";
import { useCart } from "@/context/cart";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

/**
 * Header account icon. Signed out: starts Shopify's hosted sign-in (which
 * also creates accounts). Signed in: a menu with the customer's name,
 * "My account" (Shopify's account page) and "Sign out".
 */
export default function UserMenu() {
  const { status, customer, accountUrl, signIn, signOut } = useAuth();
  const { resetCart } = useCart();
  const [redirecting, setRedirecting] = useState(false);

  async function handleSignIn() {
    setRedirecting(true);
    try {
      await signIn(); // Navigates away to Shopify on success.
    } catch (error) {
      console.error("Couldn't start sign-in:", error);
      setRedirecting(false);
    }
  }

  async function handleSignOut() {
    // Start the next shopper on this device with an empty cart, not one
    // linked to this customer.
    resetCart();
    await signOut();
  }

  if (status !== "signedIn" || !customer) {
    return (
      <button
        className="relative p-1"
        aria-label="Sign in or create an account"
        disabled={status === "loading" || redirecting}
        onClick={handleSignIn}
      >
        <CircleUser className="icon" />
      </button>
    );
  }

  // First letter of the first name, falling back to the email (Shopify
  // accounts created by email code often have no name yet).
  const initial = (customer.firstName?.trim() || customer.email || "")
    .charAt(0)
    .toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="relative p-1" aria-label="Account menu">
        {initial ? (
          // Same 1.5rem size as the other header icons.
          <span
            aria-hidden
            className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
          >
            {initial}
          </span>
        ) : (
          <CircleUser className="icon" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block text-sm text-foreground">
              {customer.firstName ? `Hi, ${customer.firstName}` : "Signed in"}
            </span>
            {customer.email && (
              <span className="block truncate">{customer.email}</span>
            )}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {accountUrl && (
          <DropdownMenuItem render={<a href={accountUrl} />}>
            My account
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={handleSignOut}>Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

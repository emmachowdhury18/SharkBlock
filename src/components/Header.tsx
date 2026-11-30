import { links } from "@/constants/links";
import { Menu, ShoppingCart, X } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink } from "react-router";
import { Drawer, DrawerContent, DrawerFooter, DrawerHeader } from "./ui/drawer";
import { Button } from "./ui/button";
import QuantityControl from "./QuantityControl";
import UserMenu from "./UserMenu";
import { useCart } from "@/context/cart";

export default function Header() {
  const {
    cart,
    totalQuantity: itemCount,
    isSyncing,
    getQuantity,
    setQuantity,
    getError,
    prepareCheckout,
  } = useCart();
  const [goingToCheckout, setGoingToCheckout] = useState(false);

  // Pressing Back from checkout can restore this page from the browser's
  // back/forward cache with the button still disabled; re-enable it.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setGoingToCheckout(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  async function handleCheckout() {
    setGoingToCheckout(true);
    // Finishes pending cart work and refreshes the signed-in customer's link
    // to the cart, so checkout pre-fills their details.
    const url = await prepareCheckout();
    if (url) {
      window.location.assign(url);
    } else {
      setGoingToCheckout(false);
    }
  }
  // Lines being reduced to 0 disappear immediately rather than after the sync.
  const visibleLines =
    cart?.lines.nodes.filter((line) => getQuantity(line.merchandise.id) > 0) ??
    [];
  const [navSidebarOpen, setNavSidebarOpen] = useState(false);
  const [cartSidebarOpen, setCartSidebarOpen] = useState(false);
  const closeNavSidebar = () => setNavSidebarOpen(false);
  const closeCartSidebar = () => setCartSidebarOpen(false);

  return (
    <>
      <header className="header-grid">
        {/* Hamburger menu for small screens */}
        <button
          className="sidebar-button justify-self-start"
          aria-label="Open Navigation Sidebar"
          aria-expanded={navSidebarOpen}
          onClick={() => setNavSidebarOpen(true)}
        >
          <Menu className="icon" />
        </button>
        {/* Desktop header */}
        <p className="logo justify-self-start">
          <NavLink to="/">SharkBlock</NavLink>
        </p>
        {links.map(({ to, label }) => (
          <p key={to} className="justify-self-center header-nav-link">
            <NavLink to={to}>{label}</NavLink>
          </p>
        ))}
        {/* One grid cell for both icons, so the header grid keeps its columns. */}
        <div className="justify-self-end flex items-center gap-2">
          <UserMenu />
          <button
            className="relative p-1"
            aria-label="Open Cart Sidebar"
            aria-expanded={cartSidebarOpen}
            onClick={() => setCartSidebarOpen(true)}
          >
            <ShoppingCart className="icon" />
            {itemCount > 0 && <span className="item-count">{itemCount}</span>}
          </button>
        </div>
      </header>

      {/* Sidebar for small screens */}
      <Drawer
        open={navSidebarOpen}
        onOpenChange={setNavSidebarOpen}
        swipeDirection="left"
      >
        <DrawerContent>
          <DrawerHeader className="flex-row justify-end">
            <button
              aria-label="Close Navigation Sidebar"
              onClick={closeNavSidebar}
            >
              <X className="icon" />
            </button>
          </DrawerHeader>
          <nav>
            <ul className="flex flex-col gap-6 p-4">
              {links.map(({ to, label }) => (
                <li key={to}>
                  <p className="nav-link">
                    <NavLink to={to} onClick={closeNavSidebar}>
                      {label}
                    </NavLink>
                  </p>
                </li>
              ))}
            </ul>
          </nav>
        </DrawerContent>
      </Drawer>

      {/* Cart sidebar */}
      <Drawer
        open={cartSidebarOpen}
        onOpenChange={setCartSidebarOpen}
        swipeDirection="right"
      >
        <DrawerContent>
          <DrawerHeader className="flex-row justify-end">
            <button aria-label="Close Cart Sidebar" onClick={closeCartSidebar}>
              <X className="icon" />
            </button>
          </DrawerHeader>
          <div className="flex-1 overflow-y-auto p-4">
            {visibleLines.length === 0 ? (
              <p className="nav-link">Your cart is empty</p>
            ) : (
              <ul className="flex flex-col gap-4">
                {visibleLines.map((line) => (
                  <li key={line.id} className="flex items-center gap-3">
                    {line.merchandise.product.featuredImage && (
                      <img
                        src={line.merchandise.product.featuredImage.url}
                        alt={line.merchandise.product.featuredImage.altText ?? ""}
                        className="h-16 w-16 rounded-md object-cover"
                      />
                    )}
                    <div className="flex flex-1 flex-col gap-1">
                      <p className="body-text text-sm">
                        {line.merchandise.product.title}
                      </p>
                      <p className="body-text text-sm">
                        ${line.merchandise.price.amount}
                      </p>
                      <QuantityControl
                        variant="compact"
                        quantity={getQuantity(line.merchandise.id)}
                        onChange={(next) =>
                          setQuantity(line.merchandise.id, next)
                        }
                        itemName={line.merchandise.product.title}
                      />
                      {getError(line.merchandise.id) && (
                        <p role="alert" className="text-xs text-destructive">
                          {getError(line.merchandise.id)}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {cart && visibleLines.length > 0 && (
            <DrawerFooter>
              <p className="body-text">
                Total: ${cart.cost.totalAmount.amount}{" "}
                {cart.cost.totalAmount.currencyCode}
              </p>
              {/* Wait for pending quantity changes so checkout sees the right cart. */}
              {isSyncing ? (
                <Button disabled>Updating cart…</Button>
              ) : (
                <Button disabled={goingToCheckout} onClick={handleCheckout}>
                  {goingToCheckout ? "Going to checkout…" : "Checkout"}
                </Button>
              )}
            </DrawerFooter>
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}

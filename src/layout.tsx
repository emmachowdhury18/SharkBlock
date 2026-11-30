import "./globals.css";
import "@fontsource/bebas-neue";
import "@fontsource/lato";
import { Outlet } from "react-router";
import Header from "./components/Header";
import Footer from "./components/Footer";
import { AuthProvider } from "./context/AuthProvider";
import { CartProvider } from "./context/CartProvider";

function Layout() {
  return (
    // AuthProvider is outside CartProvider so the cart can link to the customer.
    <AuthProvider>
      <CartProvider>
        <div className="background">
          <Header />
          <main className="main-content">
            <Outlet />
          </main>
          <Footer />
        </div>
      </CartProvider>
    </AuthProvider>
  );
}

export default Layout;

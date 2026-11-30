import { createBrowserRouter, RouterProvider } from "react-router";
import "./index.css";
import { createRoot } from "react-dom/client";
import About from "./components/About.tsx";
import CustomerTestimonials from "./components/CustomerTestimonials.tsx";
import Shop from "./components/Shop.tsx";
import { StrictMode } from "react";
import Home from "./components/Home.tsx";
import Layout from "./layout.tsx";
import AccountCallback from "./components/AccountCallback.tsx";

const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, element: <Home /> }, 
      { path: "about", element: <About /> },
      { path: "customer-testimonials", element: <CustomerTestimonials /> },
      { path: "shop", element: <Shop /> },
      // Must match CALLBACK_PATH in src/lib/customerAccount.ts.
      { path: "account/callback", element: <AccountCallback /> },
    ],
  },
])

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
)

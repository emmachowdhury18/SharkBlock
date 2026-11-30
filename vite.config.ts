import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from "path"
import tailwindcss from "@tailwindcss/vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Allow the ngrok dev tunnel so Shopify sign-in (which requires HTTPS
    // callback URLs, never localhost) can be tested against the local dev server.
    allowedHosts: ["aroma-reptilian-renewed.ngrok-free.dev"],
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
})

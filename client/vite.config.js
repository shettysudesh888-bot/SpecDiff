import react from "@vitejs/plugin-react";
import process from "node:process";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// The API runs on 127.0.0.1:5000. The dev server forwards /api to it, so requests are same-origin
// during development and CORS does not apply.
const API_TARGET = process.env.SPECDIFF_API_TARGET || "http://127.0.0.1:5000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "localhost",
    port: 5173,
    strictPort: true,
    proxy: { "/api": { target: API_TARGET } },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.js"],
  },
});

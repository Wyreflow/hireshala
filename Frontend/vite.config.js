import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { createRequire } from 'module';

var require = createRequire(import.meta.url);
var module = { exports: {} };

export default defineConfig({
  plugins: [react(), tailwindcss()],

  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/setupTests.js",
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: [
        "src/services/college/**",
        "src/services/admin/CollegeEnquiryModal.jsx",
        "src/pages/admin/CollegeTpoEnquiries/**",
      ],
      exclude: [
        "**/*.test.*",
        "src/pages/admin/CollegeTpoEnquiries/data/**",
      ],
    },
  },

  esbuild: {
    drop: process.env.NODE_ENV === "production" ? ["console", "debugger"] : [],
  },

  // Allow Cloudflare Tunnel URLs for testing
  server: {
    allowedHosts: true,
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    },
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
      "/auth": {
        target: "http://localhost:5000/api/v1",
        changeOrigin: true,
      },
    },
  },

  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (
              id.includes("react-dom") ||
              id.includes("react-router-dom") ||
              id.includes("react/")
            ) {
              return "vendor-react";
            }

            if (id.includes("lucide-react")) {
              return "vendor-icons";
            }

            if (id.includes("gsap")) {
              return "vendor-gsap";
            }

            if (id.includes("@tiptap")) {
              return "vendor-editor";
            }

            if (id.includes("react-pdf") || id.includes("pdfjs-dist")) {
              return "vendor-pdf";
            }

            if (
              id.includes("axios") ||
              id.includes("zod") ||
              id.includes("react-hook-form")
            ) {
              return "vendor-utils";
            }

            return "vendor-others";
          }
        },
      },
    },
  },
});

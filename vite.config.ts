import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

/**
 * GitHub Pages answers a path without a file with status 404 (and 404.html), and social apps show no preview for that.
 * A copy of the app per public page gives those a normal 200; every other path still falls back to 404.html.
 */
const publicPages = () => ({
  name: "public-pages",
  apply: "build" as const,
  enforce: "post" as const,
  closeBundle: {
    order: "post" as const,
    sequential: true,
    handler() {
      const dist = path.resolve(__dirname, "dist");
      for (const page of ["start", "auth", "privacy", "terms", "404"]) fs.copyFileSync(`${dist}/index.html`, `${dist}/${page}.html`);
    },
  },
});

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    // Installable web app: home-screen icon, full screen, app shell cached for quick starts.
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["apple-touch-icon.png", "favicon-48.png"],
      manifest: {
        name: "Generalist Fitness by robbethecoach",
        short_name: "Generalist",
        description: "A self-adapting training and health plan built on Robbe's method.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#F3EEE6",
        theme_color: "#1D1D1B",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        // The waitlist page always comes from the network, so nobody sees an old offer.
        navigateFallbackDenylist: [/^\/start/],
        globPatterns: ["**/*.{js,css,html,png,svg,ico,woff2,ttf}"],
        globIgnores: ["og-image.png", "start.html", "auth.html", "privacy.html", "terms.html", "404.html"],
        // Member data always comes fresh from Supabase: never served from the cache.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname.endsWith(".supabase.co"),
            handler: "NetworkOnly",
          },
        ],
      },
    }),
    publicPages(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
}));
